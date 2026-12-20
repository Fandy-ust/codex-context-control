import SwiftUI

struct QuotaActivationView:View {
    @ObservedObject var model:Controller
    @State private var notifications=true
    @State private var creditsNotifications=true
    @State private var stopOnCredits=false
    @State private var creditsTrigger="both"
    @State private var weekly=false
    @State private var scheduleMode="off"
    @State private var date=Calendar.current.date(bySettingHour:8,minute:0,second:0,of:Date()) ?? Date()
    @State private var tolerance=10
    @State private var saving=false
    @State private var message=""
    private var active:Bool{model.quotaActivation?.busy == true || ["waiting","running","verifying"].contains(model.quotaActivation?.job?.status ?? "")}
    var body:some View {
        VStack(alignment:.leading,spacing:14){
            Text(L("额度保护与预约")).font(.headline)
            creditsSettings
            Toggle(L("额度重置系统通知"),isOn:$notifications).toggleStyle(.switch)
            Text(L("5 小时、每周额度重置时提醒；同时重置合并通知。需保持管理器在后台运行，并允许系统通知。无需开启自动发消息。")).font(.caption).foregroundStyle(.secondary)
            DisclosureGroup(L("自动启动与预约")){VStack(alignment:.leading,spacing:14){
            Text(L("使用 GPT-6 Luna 发送独立短消息，收到回复即停止，每次最多尝试 3 次。")).font(.caption).foregroundStyle(.secondary)
            Toggle(L("周额度重置后自动启动"),isOn:$weekly).toggleStyle(.switch)
            Picker(L("预约方式"),selection:$scheduleMode){Text(L("不预约")).tag("off");Text(L("每天重复")).tag("daily");Text(L("仅明天一次")).tag("once")}.pickerStyle(.segmented)
            DatePicker(L("触发时间（本机时间）"),selection:$date,displayedComponents:[.hourAndMinute]).disabled(scheduleMode=="off")
            Text(L("单次只在明天的指定时间执行；每天重复会在下一个指定时间开始，之后每天执行。电脑需保持唤醒、服务运行；错过超过 15 分钟不补发，当天错过不影响后续每日预约。")).font(.caption).foregroundStyle(.secondary)
            if let at=model.quotaActivation?.config.scheduledAt{Text(L("已保存的下次预约：{0}",Date(timeIntervalSince1970:at/1000).formatted(date:.abbreviated,time:.shortened))).font(.caption).foregroundStyle(.secondary)}
            DisclosureGroup(L("高级选项")){
            Stepper(L("重置时间容差（分钟）：{0}",String(tolerance)),value:$tolerance,in:1...60)
            Text(L("以新到期时间接近当前时间 + 7 天确认周重置；预约启动则检查 + 5 小时。")).font(.caption).foregroundStyle(.secondary)
            }
            }.padding(.top,12)}
            HStack{
                Button(L("保存设置")){Task{let parts=Calendar.current.dateComponents([.hour,.minute],from:date);await command(["action":"configure","notificationsEnabled":notifications,"creditsNotificationsEnabled":creditsNotifications,"stopOnCreditsEnabled":stopOnCredits,"creditsTrigger":creditsTrigger,"weeklyEnabled":weekly,"toleranceMinutes":tolerance,"scheduleMode":scheduleMode,"scheduleTime":String(format:"%02d:%02d",parts.hour ?? 8,parts.minute ?? 0)])}}
                Button(L("立即启动一次")){Task{await command(["action":"run"])}}.disabled(active)
                Button(L("停止并取消预约")){Task{await command(["action":"cancel"]);scheduleMode=model.quotaActivation?.config.scheduleMode ?? "off"}}
            }.disabled(saving || !model.serviceAvailable)
            if let job=model.quotaActivation?.job{Text("\(job.status) · \(job.attempts)/3 · \(L(job.message ?? ""))").font(.caption)}
            if !message.isEmpty{Text(message).font(.caption)}
            Divider()
            DisclosureGroup(L("预约时间建议")){VStack(alignment:.leading,spacing:12){
            Text(L("起床前提前多久")).font(.headline)
            if let r=model.quotaActivation?.recommendation,let lead=r.leadHours{
                Text(L("建议提前 {0} 小时触发",lead.formatted()))
                Text(L("近期 {0} 个周期，预计活跃使用 {1} 小时用完；建议范围提前 {2}–{3} 小时。",String(r.sampleCount),(r.consumptionHours ?? 0).formatted(),(r.leadMinHours ?? 0).formatted(),(r.leadMaxHours ?? 0).formatted())).font(.caption)
            }else{Text(L("有效历史不足，至少需要 3 个有足够用量的周期。")).font(.caption)}
            Text(L("按近 21 天、最多 10 个周期估算：提前量 = 5 小时 − 预计用完时间。由你按起床时间设置预约，不保证实际耗尽时间。")).font(.caption).foregroundStyle(.secondary)
            }.padding(.top,12)}
        }.padding(20).onAppear{if let c=model.quotaActivation?.config{notifications=c.notificationsEnabled != false;creditsNotifications=c.creditsNotificationsEnabled != false;stopOnCredits=c.stopOnCreditsEnabled == true;creditsTrigger=c.creditsTrigger ?? "both";weekly=c.weeklyEnabled;tolerance=c.toleranceMinutes;scheduleMode=c.scheduleMode ?? (c.scheduledAt != nil ? "once":"off");if let time=c.scheduleTime{let parts=time.split(separator:":").compactMap{Int($0)};if parts.count==2{date=Calendar.current.date(bySettingHour:parts[0],minute:parts[1],second:0,of:Date()) ?? date}}else if let at=c.scheduledAt{date=Date(timeIntervalSince1970:at/1000)}}}
    }
    private var creditsSettings:some View {
        VStack(alignment:.leading,spacing:10){
            Text(L("Credits 使用保护")).font(.headline)
            Toggle(L("套餐额度耗尽时通知"),isOn:$creditsNotifications).toggleStyle(.switch)
            Picker(L("触发条件"),selection:$creditsTrigger){Text(L("5 小时和每周额度都为 0")).tag("both");Text(L("任意一项额度为 0")).tag("either")}.pickerStyle(.menu)
            Toggle(L("触发时停止全部当前任务（每轮一次）"),isOn:$stopOnCredits).toggleStyle(.switch)
            Text(L("仅对已接入管理器的会话生效；暂停所有队列并请求中断当前任务。额度恢复后重新启用下一轮保护。额度为 0 不代表已实际扣除 Credits。")).font(.caption).foregroundStyle(.secondary)
            if let result=model.quotaActivation?.creditsProtection?.result{Text(L(result.message)).font(.caption).foregroundStyle(.orange)}
            Divider()
        }
    }
    private func command(_ body:[String:Any]) async {
        saving=true;defer{saving=false}
        do{model.quotaActivation=try JSONDecoder().decode(QuotaActivationState.self,from:await model.api(ControlAPI.quotaActivation,body:body));message=L("设置已保存")}
        catch{message=error.localizedDescription}
    }
}

private struct ReservePeriodControl:View {
    @ObservedObject var model:Controller
    let period:QuotaReserveState.Period
    let value:Int
    @State private var drag:Double?
    @State private var center:Int?
    @State private var text=""
    @FocusState private var editing:Bool
    private var range:ClosedRange<Double>{
        let base=center ?? value
        return Double(max(0,base-8))...Double(min(100,base+8))
    }
    var body:some View {
        VStack(spacing:6){
            HStack {
                Text(L(period.key=="five" ? "5小时":"每周")).bold().foregroundStyle(period.hit ? Color.orange:Color.primary)
                Spacer(minLength:0)
                Toggle(L(period.paused ? "已暂停":"暂停本周期"),isOn:Binding(get:{period.paused},set:{model.setReserve("pause-"+period.key,$0,reset:period.reset)}))
                    .disabled(!period.known || model.quotaReserve?.enabled != true)
            }
            HStack(spacing:4){
                Slider(value:Binding(get:{drag ?? Double(value)},set:{drag=$0}),in:range,step:1,onEditingChanged:{active in
                    if active {center=value}
                    else {if let drag {model.setReserve(period.key,Int(drag))};drag=nil;center=nil}
                })
                TextField("",text:Binding(get:{editing ? text:String(Int(drag ?? Double(value)))},set:{input in
                    if input.isEmpty {text="";return}
                    if let n=Int(input), (0...100).contains(n){text=input;model.setReserve(period.key,n)}
                })).focused($editing).frame(width:36).multilineTextAlignment(.center)
                    .onChange(of:editing){_,on in if on {text=String(value)}}
                    .onSubmit{editing=false}
                Text("%").foregroundStyle(.secondary)
            }
        }.frame(maxWidth:.infinity)
    }
}

struct ReservePanel:View {
    @ObservedObject var model:Controller
    var settings=false
    var body:some View {
        if let r=model.quotaReserve {
            VStack(alignment:.leading,spacing:8){
                HStack {
                    Text(L("Chat 额度限制")).font(.headline)
                    Spacer()
                    Toggle(L(!r.enabled ? "保护已关闭":r.bypass ? "已临时放行":r.pending ? "等待额度确认":r.reached ? (r.force ? "已拦截":"已到保留线"):(r.force ? "强制":"仅提醒")),isOn:Binding(get:{r.enabled},set:{model.setReserve("enabled",$0)}))
                        .help(L("全局额度保护"))
                }
                HStack(spacing:14){
                    ForEach(r.periods){p in ReservePeriodControl(model:model,period:p,value:p.key=="five" ? r.five:r.week)}
                }
                if settings {
                    Toggle(L("达到保留线时禁止新任务"),isOn:Binding(get:{r.force},set:{model.setReserve("force",$0)}))
                    Toggle(L("同时停止进行中的任务"),isOn:Binding(get:{r.stopRunning},set:{model.setReserve("stopRunning",$0)})).disabled(!r.force)
                    Text(L("关闭拦截后仅提醒。切号后先核对额度。临时放行只对本账号有效，至触发限制的周期重置；无可用周期时放行 1 小时。")).foregroundStyle(.secondary)
                }
                if settings || r.blocked || r.bypass {
                    HStack {
                        Toggle(L("本账号临时放行"),isOn:Binding(get:{r.bypass},set:{model.setReserve("pause-current",$0)})).disabled(r.login==nil)
                        if r.bypass { Text(Date(timeIntervalSince1970:Double(r.until)),style:.relative) }
                    }
                }
                InterruptedChatList(model:model,rows:r.interrupted ?? [],settings:settings)
                if let error=model.reserveError {Text(error).foregroundStyle(.orange)}
            }.font(.caption).toggleStyle(.switch).controlSize(.small).padding(10)
             .background(Color.secondary.opacity(0.08),in:RoundedRectangle(cornerRadius:14))
        }
    }
}

private struct InterruptedChatList:View {
    @ObservedObject var model:Controller
    let rows:[InterruptedChat]
    let settings:Bool
    var body:some View {
        Divider()
        HStack {
            Text(L("中断列表")+" · "+String(rows.count)).bold()
            Spacer()
            Toggle(L("额度恢复后自动继续"),isOn:Binding(get:{model.quotaReserve?.autoResume == true},set:{model.setReserve("autoResume",$0)}))
                .toggleStyle(.switch).controlSize(.small)
        }
        if !rows.isEmpty {
            HStack {
                Text(L("使用当前账号继续原聊天")).foregroundStyle(.secondary)
                Spacer()
                Button(L("全部继续")){model.continueChats(rows.filter{!$0.busy})}
                    .buttonStyle(.borderedProminent).disabled(rows.allSatisfy{$0.busy} || model.quotaReserve?.login==nil)
            }
            ScrollView {
                VStack(alignment:.leading,spacing:8){
                    ForEach(rows){ row in
                        VStack(alignment:.leading,spacing:2){
                            HStack {
                                Text(row.name).lineLimit(1).help(row.name)
                                Spacer()
                                if row.busy {ProgressView().controlSize(.small)}
                                else {
                                    Button(L("继续")){model.continueChats([row])}.disabled(model.quotaReserve?.login==nil)
                                    Button(L("移除")){model.continueChats([row],dismiss:true)}.buttonStyle(.plain)
                                }
                            }
                            if let error=row.error { Text(L(error)).foregroundStyle(.orange) }
                            else if settings {Text(Date(timeIntervalSince1970:row.at/1000),style:.relative).foregroundStyle(.secondary)}
                        }
                    }
                }
            }.frame(height:min(132,CGFloat(rows.count)*(settings ? 54:36)))
            if settings {Text(L("使用当前账号在原聊天发送继续指令。移除仅清除本机记录。")).foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true)}
        }
    }
}
struct ReserveToolbox:View {
    @ObservedObject var model:Controller
    @State private var open=false
    @State private var annual=false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body:some View {
        VStack(alignment:.trailing,spacing:10){
            if open {
                VStack(alignment:.leading){
                    HStack {
                        Text(L("快捷工具箱")).font(.headline)
                        Spacer()
                        Button(L("加入中断列表")){model.addInterrupted()}
                            .disabled(model.selected == nil || model.selected?.ambiguous == true || model.selected?.ephemeral == true || model.selected?.canAcceptDirectInput == false || model.quotaReserve?.interrupted?.contains(where:{$0.id == model.selectedID}) == true)
                        Button(L("中断当前聊天")){model.interruptSelected()}
                            .disabled(model.selected?.connected != true || model.selected?.turnId == nil || !["active","inProgress"].contains(model.selected?.status ?? "") || model.selected?.ephemeral == true || model.selected?.canAcceptDirectInput == false)
                    }
                    ReservePanel(model:model)
                }.padding(12).frame(width:376).background(.regularMaterial,in:RoundedRectangle(cornerRadius:20))
                 .shadow(color:.black.opacity(0.25),radius:18,y:8)
                 .transition(.scale(scale:0.45,anchor:.bottomTrailing).combined(with:.opacity))
            } else {
                Button{annual=true}label:{
                    Image(systemName:"book.pages").font(.title3).foregroundStyle(Color(red:1,green:0.86,blue:0.60))
                        .frame(width:42,height:42)
                        .background(Color(red:0.13,green:0.23,blue:0.41),in:RoundedRectangle(cornerRadius:15))
                        .overlay(RoundedRectangle(cornerRadius:15).stroke(.orange.opacity(0.5)))
                }.buttonStyle(.plain).help(L("年度报告")).accessibilityLabel(L("年度报告"))
                 .sheet(isPresented:$annual){AnnualReportView(model:model)}
            }
            Button{withAnimation(reduceMotion ? nil:.spring(response:0.38,dampingFraction:0.72)){open.toggle()}}label:{
                Image(systemName:"wrench.and.screwdriver").frame(width:42,height:42)
                    .foregroundStyle(model.quotaReserve?.blocked==true ? Color.orange:Color.primary)
                    .background(open ? PanelStyle.blue:Color.secondary.opacity(0.25),in:RoundedRectangle(cornerRadius:15))
            }.buttonStyle(.plain).help(L("快捷工具箱"))
            .overlay(alignment:.topTrailing){
                if let n=model.quotaReserve?.interrupted?.count,n>0 {
                    Text(String(n)).font(.caption2).padding(4).background(PanelStyle.blue,in:Capsule()).offset(x:5,y:-5).allowsHitTesting(false)
                }
            }
        }
    }
}
