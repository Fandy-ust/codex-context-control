import SwiftUI
import AppKit

private let gold = Color(red:1,green:0.85,blue:0.57)
private let night = Color(red:0.04,green:0.11,blue:0.24)
private let stops = ["始发站","星光日历","创作时刻","午夜之后","星期几","高光日","同行伙伴","沿途里程","多账号","最贵榜","缓存榜","输入榜","输出榜","请求榜","天价一问","订阅史","年度账单","纪念车票"]
private let metrics = ["cost","warm","input","output","requests","single"]
private let metricLabels = ["API 估价","缓存命中率","输入 tokens","输出 tokens","请求数"]
private let titles = ["小金库都花在哪儿了？","精打细算小能手","谁的胃口最大？","年度话痨，非你莫属","又来找我啦？","这一问，值千金"]
private func usd(_ value:Double)->String {
    value.formatted(.currency(code:"USD").locale(Locale(identifier:"en_US")).precision(.fractionLength(value>0 && value<1 ? 4 : 2)))
}

private struct AnnualData:Decodable {
    let years:[AnnualYear],accounts:[AnnualAccount],pending:Bool,unreadable:Int,timeZone:String
}
private struct AnnualYear:Decodable {
    struct Model:Decodable {let name:String?,count:Int}
    struct Item:Decodable {
        let name:String,usd:Double,rate:Double?
        let requests:Int,output:Int,input:Int,priced:Int,samples:Int
    }
    struct Single:Decodable {
        let name:String?,model:String?,project:String?,date:String,time:String,usd:Double
    }
    struct Day:Decodable {let date:String,count:Int}
    let year:String,first:String,last:String,peakDate:String
    let days:Int,requests:Int,streak:Int,peakRequests:Int,peakHour:Int,hours:[Int],daily:[Day]
    let weekdays:[Int],nightDays:Int,nightRequests:Int,single:[Single]
    let models:[Model],tokenModels:[Model]?,modelCount:Int,input:Int,output:Int,priced:Int,usd:Double
    let chats:[String:[Item]],projects:[String:[Item]]
}
private struct AnnualAccount:Decodable,Identifiable {
    struct Total:Decodable {let year:String,tokens:Int,usd:Double,priced:Int,months:Int}
    let id:String,label:String?,plan:String?,totals:[Total],selected:Bool
    struct Observation:Decodable {let plan:String,date:String,expires:String?}
    let observations:[Observation],plans:[String:[AnnualPlan]]
    struct Estimate:Decodable {
        struct Cycle:Decodable {let start:String,end:String,kind:String}
        let days:Int,genericPro:Bool,lines:[AnnualPlan],cycles:[Cycle]
    }
    let estimates:[String:Estimate]?
    func estimate(_ year:String)->Estimate? {
        (plans[year] ?? []).isEmpty ? estimates?[year]:nil
    }
    func cost(_ year:String)->Double? {
        let lines=estimate(year)?.lines ?? plans[year] ?? []
        if !lines.isEmpty || estimate(year) != nil{return lines.reduce(0.0){$0+$1.rate*Double($1.months)}}
        return unknown || !totals.contains(where:{$0.year==year}) ? 0:nil
    }
    var unknown:Bool {id=="unassigned" || id=="unidentified"}
    var title:String {unknown ? L("未归属记录") : (label ?? L("账号")+" · "+String(id.suffix(6)))}
}
private struct AnnualPlan:Decodable {
    static let rates = ["plus":20.0,"pro100":100,"pro200":200,"pro500":500,"free":0]
    var kind:String,rate:Double,months:Int
    var amount:Double {Self.rates[kind] ?? rate}
    static func initial(_ a:AnnualAccount,_ year:String)->[Self] {
        if let saved=a.plans[year],!saved.isEmpty{return saved}
        let hint=(a.plan ?? "").lowercased().filter{$0.isLetter || $0.isNumber}
        return [Self(kind:rates[hint]==nil ? "":hint,rate:rates[hint] ?? 0,months:-1)]
    }
}

private struct AnnualPlanRow:View {
    @Binding var line:AnnualPlan
    let remove:()->Void
    var body:some View {
        HStack {
            Picker(L("选择套餐"),selection:$line.kind){
                Text(L("选择套餐")).tag("")
                Text("Plus · $20").tag("plus")
                ForEach([100,200,500],id:\.self){v in Text("Pro · $"+String(v)).tag("pro"+String(v))}
                Text("Free").tag("free")
                Text(L("自定义")).tag("custom")
            }.labelsHidden().frame(width:130)
            .onChange(of:line.kind){_,v in
                if v=="free"{line.months=0}
                if v.isEmpty{line.months = -1}
            }
            if line.kind=="custom" {
                TextField(L("月费"),value:$line.rate,format:.number).frame(width:92)
            }else{Text(line.kind.isEmpty ? "—":usd(line.amount)).frame(width:92)}
            Picker(L("付费月数"),selection:$line.months){
                Text(L("待确认")).tag(-1)
                ForEach(0...12,id:\.self){v in Text(String(v)).tag(v)}
            }.labelsHidden().frame(width:105)
            Button(action:remove){Image(systemName:"minus.circle")}.help(L("移除套餐"))
        }
    }
}

private struct AnnualAccounts:View {
    @Environment(\.dismiss) private var dismiss
    let accounts:[AnnualAccount],year:String,apply:([String],[[String:Any]])->Void
    @State private var selected=Set<String>()
    @State private var plans=[[AnnualPlan]]()
    var body:some View {
        VStack(alignment:.leading,spacing:16){
            Text(L("账号与套餐")+" · "+year).font(.title2.bold()).foregroundStyle(gold)
            Text(L("年报中的选择不会切换登录账号。"))
            HStack {
                Button(L("全选")){selected=Set(accounts.map(\.id))}
                Spacer()
                Text(L("选择套餐")).frame(width:130)
                Text(L("月费")+" USD").frame(width:92)
                Text(L("付费月数")).frame(width:105).padding(.trailing,32)
            }
            ScrollView {
                ForEach(plans.indices,id:\.self){i in
                    accountRow(accounts[i],i)
                    Divider()
                }
            }.frame(height:280)
            Text(L("留空时按使用记录估算。手填月份按账号和年份保存在本机，优先用于计算。")).foregroundStyle(.secondary)
            HStack {
                Spacer()
                Button(L("取消")){dismiss()}.keyboardShortcut(.cancelAction)
                Button(L("应用"),action:save).keyboardShortcut(.defaultAction)
                    .disabled(selected.isEmpty || plans.joined().contains{$0.amount<0 || $0.amount>999999 || ($0.kind.isEmpty && $0.months>=0)})
            }
        }.padding(26).frame(width:740).background(night).preferredColorScheme(.dark)
        .onAppear {
            selected=Set(accounts.filter(\.selected).map(\.id))
            plans=accounts.map{AnnualPlan.initial($0,year)}
        }
    }
    private func save(){
        var entries=[[String:Any]]()
        for (a,items) in zip(accounts,plans) where !a.unknown {
            let lines:[[String:Any]]=items.filter{$0.months>=0}.map{["kind":$0.kind,"months":$0.months,"rate":$0.amount]}
            if !lines.isEmpty || a.plans[year] != nil {entries.append(["id":a.id,"lines":lines])}
        }
        dismiss()
        apply(Array(selected),entries)
    }
    private func observationHistory(_ history:[AnnualAccount.Observation])->some View {
        DisclosureGroup(L("套餐观察记录")){
            ForEach(history.indices,id:\.self){k in
                let o=history[k]
                let expiry:String=o.expires ?? "—"
                let line:String=[o.date,o.plan,L("到期日")+" "+expiry].joined(separator:" · ")
                Text(line).font(.caption)
            }
        }
    }
    private func accountRow(_ a:AnnualAccount,_ i:Int)->some View {
        let total=a.totals.first{$0.year==year}
        let price=(total?.priced ?? 0)>0 ? usd(total?.usd ?? 0) : "—"
        let history=a.observations
        let years=a.plans.keys.filter{$0 != year}.sorted()
        let toggle=Binding<Bool>(get:{selected.contains(a.id)},set:{on in
            if on {selected.insert(a.id)}else{selected.remove(a.id)}
        })
        return VStack(alignment:.leading) {
            HStack {
                Toggle(isOn:toggle){
                    VStack(alignment:.leading){
                        Text(a.title+"  "+(a.plan ?? "")).lineLimit(1).help(a.title)
                        Text((total?.tokens ?? 0).formatted()+" Tokens · "+price).font(.caption)
                    }
                }
                Spacer()
                if a.unknown {Text(L("未归属记录不计套餐费。"))}
                else {
                    VStack(alignment:.leading) {
                        ForEach(plans[i].indices,id:\.self){j in
                            AnnualPlanRow(line:$plans[i][j]){plans[i].remove(at:j)}
                        }
                        Button("＋ "+L("添加套餐")){plans[i].append(AnnualPlan(kind:"",rate:0,months:-1))}
                            .disabled(plans[i].count>=12)
                    }
                }
            }
            if let estimated=a.estimate(year),!estimated.cycles.isEmpty {
                DisclosureGroup(L("估算周期")){
                    ForEach(estimated.cycles,id:\.start){c in
                        Text(c.start+" → "+c.end+" · "+c.kind).font(.caption)
                    }
                }
            }
            if !years.isEmpty {
                DisclosureGroup(L("往年套餐")){
                    ForEach(years,id:\.self){date in
                        let lines=a.plans[date] ?? []
                        let items:[String]=lines.map { plan in
                            "\(plan.kind) × \(plan.months) · \(usd(plan.rate))"
                        }
                        Text(date+" · "+items.joined(separator:" + "))
                    }
                }
            }
            if !history.isEmpty {observationHistory(history)}
        }.padding(.vertical,6)
    }
}

private struct AnnualLift:ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var hovering=false
    var scale:CGFloat=1.025
    func body(content:Content)->some View {
        content.scaleEffect(hovering && !reduceMotion ? scale:1)
            .brightness(hovering ? 0.06:0)
            .animation(reduceMotion ? nil:.easeOut(duration:0.18),value:hovering)
            .contentShape(Rectangle()).onHover{hovering=$0}
    }
}

private struct AnnualClock:View {
    let year:AnnualYear
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var preview:Int?
    private var hour:Int {preview ?? year.peakHour}
    private var time:String {String(format:"%02d:00 – %02d:00",hour,(hour+1)%24)}
    private var count:String {year.hours[hour].formatted()}
    private func length(_ i:Int)->CGFloat {
        2+40*CGFloat(year.hours[i])/CGFloat(max(1,year.hours[year.peakHour]))
    }
    private func ray(_ i:Int)->some View {
        let selected=preview==i
        let height=length(i)+(selected ? 10:0)
        let tint=selected || i==year.peakHour ? gold:Color(red:0.61,green:0.78,blue:1)
        return ZStack {
            Rectangle().fill(.white.opacity(0.16)).frame(width:1,height:52).offset(y:-76)
            Capsule().fill(tint).frame(width:selected ? 8:6,height:height+6)
                .shadow(color:gold.opacity(selected ? 0.6:0),radius:5)
                .offset(y:-61-height/2)
                .opacity(selected ? 1:year.hours[i]==0 ? 0.32:preview==nil ? 1:0.6)
        }.rotationEffect(.degrees(Double(i)*15))
        .animation(reduceMotion ? nil:.easeOut(duration:0.2),value:preview)
    }
    private func label(_ i:Int)->some View {
        let angle=CGFloat(i)*CGFloat.pi/12
        return Text(L("{0} 次",count)).font(.callout.bold()).foregroundStyle(night)
            .padding(.horizontal,10).padding(.vertical,5).background(gold,in:Capsule())
            .fixedSize().shadow(radius:4)
            .offset(x:sin(angle)*(111+length(i)),y: -cos(angle)*(93+length(i)))
            .allowsHitTesting(false)
    }
    private func select(_ phase:HoverPhase) {
        guard case .active(let point)=phase else{preview=nil;return}
        let x=point.x-140,y=point.y-140
        guard (50...135).contains(hypot(x,y)) else{preview=nil;return}
        preview=(Int((atan2(x,-y)*12/CGFloat.pi).rounded())+24)%24
    }
    private var dial:some View {
        ZStack {
            Circle().stroke(.white.opacity(0.38),style:StrokeStyle(lineWidth:1,dash:[1,5])).frame(width:220,height:220)
            ForEach(year.hours.indices,id:\.self){i in ray(i)}
            Circle().fill(night).overlay(Circle().stroke(.white.opacity(0.3))).frame(width:100,height:100)
            Text(String(format:"%02d:00",hour)).font(.system(size:21,design:.serif)).foregroundStyle(gold)
            if let preview {label(preview)}
            else {
                Text("00").offset(y:-128)
                Text("06").offset(x:128)
                Text("12").offset(y:128)
                Text("18").offset(x:-128)
            }
        }.frame(width:280,height:280).contentShape(Rectangle()).onContinuousHover{select($0)}
        .accessibilityElement(children:.ignore).accessibilityLabel(L("你的创作时钟"))
        .accessibilityValue(time+" · "+L("{0} 次请求",count))
        .accessibilityAdjustableAction{direction in
            switch direction {
            case .increment:preview=(hour+1)%24
            case .decrement:preview=(hour+23)%24
            @unknown default:break
            }
        }
    }
    var body:some View {
        HStack(spacing:66) {
            dial
            VStack(alignment:.leading,spacing:20) {
                Text(L(hour==year.peakHour ? "最活跃时段":"所选时段")).font(.title3)
                Text(time).font(.system(size:40,weight:.medium,design:.serif)).monospacedDigit().foregroundStyle(gold)
                Text(L("这个时段共记录了 {0} 次请求。",count)).font(.title3)
            }.frame(width:320,alignment:.leading)
        }
    }
}

private struct AnnualDays:View {
    let year:AnnualYear
    let calendar:Bool
    @State private var hovered:Int?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private let days:[Int:AnnualYear.Day]
    init(year:AnnualYear,calendar:Bool){
        self.year=year
        self.calendar=calendar
        days=Self.indexDays(year,calendar:calendar)
    }
    private static func indexDays(_ year:AnnualYear,calendar:Bool)->[Int:AnnualYear.Day] {
        if !calendar {return Dictionary(uniqueKeysWithValues:year.daily.enumerated().map{($0.offset,$0.element)})}
        let formatter=ISO8601DateFormatter()
        formatter.formatOptions=[.withFullDate]
        guard let first=formatter.date(from:year.first) else{return [:]}
        let offset=(Int(first.timeIntervalSince1970/86400)+3)%7
        var result=[Int:AnnualYear.Day]()
        for day in year.daily {
            if let date=formatter.date(from:day.date){
                result[Int(date.timeIntervalSince(first)/86400)+offset]=day
            }
        }
        return result
    }
    var body:some View {
        let rows=calendar ? 7:1
        let columns=(days.keys.max() ?? 0)/rows+1
        return GeometryReader{geometry in
            let width=geometry.size.width,height=geometry.size.height
            let step=min(20,width/CGFloat(columns)),origin=(width-step*CGFloat(columns))/2
            let rowHeight=height/CGFloat(rows)
            ZStack(alignment:.topLeading){
                Canvas{ctx,_ in
                    for (index,day) in days {
                        let x=origin+(CGFloat(index/rows)+0.5)*step
                        let y=(CGFloat(index%rows)+0.5)*rowHeight
                        let share=CGFloat(day.count)/CGFloat(year.peakRequests)
                        let selected=hovered==index
                        let tint=selected || day.date==year.peakDate ? gold:Color(red:0.52,green:0.7,blue:1)
                        if calendar {
                            let radius:CGFloat=selected && !reduceMotion ? 7:5
                            let rect=CGRect(x:x-radius,y:y-radius,width:2*radius,height:2*radius)
                            ctx.fill(Path(ellipseIn:rect),with:.color(tint.opacity(0.24+0.76*sqrt(Double(share)))))
                        }else{
                            let bar=max(2,share*(height-8))*(selected && !reduceMotion ? 1.08:1)
                            let thickness=min(6,max(1,step*0.65))
                            let rect=CGRect(x:x-thickness/2,y:height-bar,width:thickness,height:bar)
                            let fill=Gradient(colors:[tint,tint.opacity(selected || day.date==year.peakDate ? 1:0.58)])
                            ctx.fill(Path(roundedRect:rect,cornerRadius:thickness/2),with:.linearGradient(fill,startPoint:CGPoint(x:x,y:rect.minY),endPoint:CGPoint(x:x,y:rect.maxY)))
                        }
                    }
                }
                if let hovered,let day=days[hovered] {
                    let x=origin+(CGFloat(hovered/rows)+0.5)*step
                    let y=calendar ? CGFloat(hovered%rows)*rowHeight:height-max(2,CGFloat(day.count)/CGFloat(year.peakRequests)*height)
                    Text(day.date+" · "+L("{0} 次请求",day.count.formatted()))
                        .font(.callout.bold()).foregroundStyle(night).padding(.horizontal,10).padding(.vertical,5)
                        .background(gold,in:Capsule()).fixedSize().position(x:x,y:y-18).allowsHitTesting(false)
                }
            }.contentShape(Rectangle()).onContinuousHover{phase in
                guard case .active(let point)=phase,point.x>=origin,point.x<width-origin else{hovered=nil;return}
                hovered=Int((point.x-origin)/step)*rows+min(rows-1,Int(point.y/rowHeight))
            }
        }.frame(width:600,height:calendar ? 126:90)
    }
}

struct AnnualReportView:View {
    @ObservedObject var model:Controller
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var report:AnnualData?
    @State private var year=""
    @State private var page=0
    @State private var accounts=false
    @State private var failed=false
    @State private var changes:[String:Any]?
    @State private var selection:[String]?
    @State private var revision=0
    @State private var forward=true
    private func move(_ to:Int){
        guard to>=0,to<stops.count,to != page else{return}
        forward=to>page
        page=to
    }
    private var slide:AnyTransition {
        if reduceMotion{return .identity}
        let x:CGFloat=forward ? 155:-155
        return .asymmetric(insertion:.offset(x:x).combined(with:.opacity),removal:.offset(x:-x).combined(with:.opacity))
    }
    private var current:AnnualYear? {report?.years.first{$0.year==year}}
    private var info:String {
        var value=L("仅按所选账号和设备保留的近 366 天记录，按本地时间划分年份。")
        if let y=current {value+="\n"+y.first+" — "+y.last+" · "+(report?.timeZone ?? "")}
        return value
    }
    var body:some View {
        VStack(spacing:12){
            toolbar
            Spacer()
            if let y=current {
                ZStack {story(y).id(page).transition(slide)}
                Spacer()
                if page>0 {navigation}
                else {nextButton(L("开启旅程")).padding(.bottom,18)}
            }else {
                Text(L(failed ? "年度报告加载失败" : report==nil ? "正在整理沿途的记录…" : "还没有可用的年度记录")).font(.title2)
                if failed || report != nil {
                    Button(L("重试")){revision+=1}
                }
                Spacer()
            }
            if let r=report,r.pending || r.unreadable>0 {
                Button(r.pending ? L("部分记录仍在整理，请稍后刷新。"):L("有 {0} 个文件未能读取。",r.unreadable)){revision+=1}
            }
        }
        .padding(24).frame(width:870,height:610)
        .background {
            ZStack {
                night
                if let url=Bundle.main.url(forResource:"annual-express",withExtension:"png"),
                   let image=NSImage(contentsOf:url){
                    Image(nsImage:image).resizable().scaledToFill()
                }
                if page>0 || current==nil {night.opacity(0.86)}
            }.frame(width:870,height:610).clipped()
        }
        .foregroundStyle(.white).preferredColorScheme(.dark)
        .animation(reduceMotion ? nil:.easeInOut(duration:0.42),value:page)
        .sheet(isPresented:$accounts) {
            if let data=report {
                AnnualAccounts(accounts:data.accounts,year:year){ids,entries in
                    selection=ids;changes=["year":year,"entries":entries];revision+=1
                }
            }
        }
        .task(id:revision){await reload()}
        .onMoveCommand{direction in
            if current != nil {
                if direction == .left {move(page-1)}
                if direction == .right {move(page+1)}
            }
        }
    }
    @MainActor private func reload() async {
        failed=false
        report=nil
        do{
            var body:[String:Any]=["annual":true]
            if let selection {body["accountIds"]=selection}
            if let changes {body["changes"]=changes}
            let response=try await model.api(ControlAPI.quotaAnalytics,body:body)
            let data=try JSONDecoder().decode(AnnualData.self,from:response)
            try Task.checkCancellation()
            if !data.years.contains(where:{$0.year==year}) {
                year=data.years.first?.year ?? data.accounts.flatMap{$0.totals}.map{$0.year}.max() ?? String(Calendar.current.component(.year,from:Date()))
            }
            changes=nil;report=data
        }catch is CancellationError{}catch{if !Task.isCancelled {failed=true}}
    }
    private var toolbar:some View {
        HStack(spacing:14){
            Label(L("年度报告"),systemImage:"tram.fill").foregroundStyle(gold).font(.headline)
            Spacer()
            if let r=report,!r.accounts.isEmpty {
                if page>0 {
                    Button("Ⅰ · "+L("年度旅程")){move(1)}
                    Button("Ⅱ · "+L("年度盘点")){move(8)}
                }
                Button(L("账号与套餐 · {0}",r.accounts.filter(\.selected).count)){accounts=true}
                if r.years.count>1 {
                    Picker(L("报告年份"),selection:$year){
                        ForEach(r.years,id:\.year){y in Text(y.year).tag(y.year)}
                    }.labelsHidden().frame(width:92)
                }else{Text(year).foregroundStyle(gold)}
            }
            Image(systemName:"info.circle").help(info).accessibilityLabel(info)
            Button{dismiss()}label:{Image(systemName:"xmark.circle").font(.title2)}
                .keyboardShortcut(.cancelAction).buttonStyle(.plain).help(L("关闭"))
        }
    }
    private func nextButton(_ label:String)->some View {
        Button{move((page+1)%stops.count)}label:{
            HStack{Text(label);Image(systemName:"arrow.right")}
                .font(.headline).foregroundStyle(night).padding(.horizontal,18).padding(.vertical,10)
                .background(gold.gradient,in:Capsule())
        }.buttonStyle(.plain).keyboardShortcut(.defaultAction)
    }
    private var navigation:some View {
        HStack {
            Button(L("上一站")){move(page-1)}
            Spacer()
            ForEach((page<8 ? 0..<8 : 8..<stops.count),id:\.self){i in
                Button{move(i)}label:{
                    VStack{Circle().frame(width:7,height:7);Text(L(stops[i])).font(.caption)}
                }.buttonStyle(.plain).foregroundStyle(i==page ? gold:Color.white.opacity(0.78)).frame(maxWidth:.infinity)
            }
            Spacer()
            nextButton(L(page==stops.count-1 ? "再看一次":"下一站"))
        }
    }
    private func title(_ text:String)->some View {
        Text(L(text)).font(.system(size:35,weight:.semibold,design:.serif)).foregroundStyle(Color(red:1,green:0.94,blue:0.83))
    }
    private func number(_ text:String,_ size:CGFloat=34)->some View {
        Text(text).font(.system(size:size,weight:.medium,design:.serif)).foregroundStyle(gold).lineLimit(1).minimumScaleFactor(0.55)
    }
    private func stat(_ label:String,_ value:String)->some View {
        VStack(spacing:8){Text(L(label));number(value).modifier(AnnualLift(scale:1.045))}.frame(maxWidth:.infinity)
    }
    @ViewBuilder private func story(_ y:AnnualYear)->some View {
        if page==0 {
            VStack(spacing:15){
                Text("✦   "+y.year+"   CODEX EXPRESS   ✦").tracking(3).foregroundStyle(gold)
                Text(L("与 Codex 同行")).font(.system(size:54,weight:.bold,design:.serif)).tracking(3)
                Text(L("这一年，有 {0} 天我们在这里相遇。",y.days)).font(.title3)
                Text(y.first+"   —   "+y.last).tracking(1)
            }.shadow(radius:8).padding(.bottom,170)
        }else{
            VStack(spacing:18) {
                Text("✦   "+String(format:"%02d",page)+"   /   "+L(stops[page])+"   ✦").tracking(2).foregroundStyle(gold)
                switch page {
                case 1: calendar(y)
                case 2:
                    title("你的创作时钟")
                    AnnualClock(year:y).id(y.year)
                case 3:
                    title(y.nightDays>0 ? "夜车乘客":"凌晨没有发车")
                    number(String(y.nightDays),56).frame(width:165,height:165).background(Circle().stroke(gold,lineWidth:2))
                        .modifier(AnnualLift(scale:1.045))
                    Text(L("个深夜"))
                    Text(L("凌晨 0 点到 6 点，留下了 {0} 次请求。",y.nightRequests.formatted()))
                case 4: weekdays(y)
                case 5:
                    title("这一天，列车满载")
                    number(y.peakDate,52)
                    Text(L("{0} 次请求",y.peakRequests.formatted()))
                    Text(L("占全年已记录请求的 {0}%",percent(y.peakRequests,y.requests)))
                    AnnualDays(year:y,calendar:false).padding(.top,22)
                case 6: models(y)
                case 7:
                    title("写下的每一个 Token")
                    Text(L("输入与输出合计"))
                    number((y.input+y.output).formatted(),52)
                    HStack{stat("输入",y.input.formatted());stat("输出",y.output.formatted())}
                    if y.priced>0 {
                        number("≈ "+usd(y.usd),24)
                    }else{Text(L("暂无可计价的请求"))}
                case 8,15: breakdown(y)
                case 9...14: ranking(y,page-9)
                case 16: bill(y)
                default: ticket(y)
                }
            }.frame(width:750)
        }
    }
    private func percent(_ n:Int,_ total:Int)->String {String(format:"%.1f",100.0*Double(n)/Double(max(1,total)))}
    private func weekdays(_ y:AnnualYear)->some View {
        let peak=CGFloat(max(1,y.weekdays.max() ?? 1))
        let names=["周一","周二","周三","周四","周五","周六","周日"]
        return VStack(spacing:20){
            title("工作日与周末")
            HStack(alignment:.bottom,spacing:30){
                ForEach(y.weekdays.indices,id:\.self){i in
                    VStack{
                        Text(y.weekdays[i].formatted())
                        Capsule().fill(i>4 ? gold:Color.blue.opacity(0.7)).frame(width:24,height:CGFloat(y.weekdays[i])/peak*130+2)
                        Text(L(names[i]))
                    }.modifier(AnnualLift(scale:1.065))
                }
            }
            Text(L("周末占全部请求的 {0}%",percent(y.weekdays[5]+y.weekdays[6],y.requests)))
        }
    }
    private func breakdown(_ y:AnnualYear)->some View {
        let selected=report?.accounts.filter(\.selected) ?? []
        return VStack(spacing:16){
            title(page==8 ? "每个账号的里程":"这一年的订阅")
            ScrollView {
                ForEach(selected){a in
                    let t=a.totals.first{$0.year==y.year}
                    HStack {
                        Text(a.title).lineLimit(1).help(a.title)
                        Spacer()
                        if page==8 {
                            Text((t?.tokens ?? 0).formatted()+" Tokens")
                            number((t?.priced ?? 0)>0 ? usd(t?.usd ?? 0):"—",22)
                        }else{
                            let estimate=a.estimate(y.year)
                            let lines=estimate?.lines ?? a.plans[y.year] ?? []
                            if let estimate {Text(L("活跃 {0} 天 · 估算",estimate.days)).font(.caption)}
                            Text(lines.map{$0.kind+" × "+String($0.months)}.joined(separator:" + "))
                            number(a.cost(y.year).map(usd) ?? L("待确认"),22)
                        }
                    }.padding(10).modifier(AnnualLift(scale:1.015))
                    Divider()
                }
            }.frame(height:200)
            if page==15 && selected.contains(where:{$0.estimate(y.year)?.genericPro==true}) {
                Text(L("Pro 未标明档位时按每月 $200 估算，可在账号与套餐中修改。")).font(.caption)
            }
            Button(L("账号与套餐")){accounts=true}
        }
    }
    private func calendar(_ y:AnnualYear)->some View {
        VStack(spacing:20){
            title("亮起的每一天")
            HStack{
                stat("活跃天数",String(y.days));stat("最长连续天数",String(y.streak))
                stat("最忙的一天",String(y.peakDate.suffix(5))+" · "+y.peakRequests.formatted())
            }
            AnnualDays(year:y,calendar:true).padding(.top,16)
            Text(L("每一点代表一天，越亮的日子请求越多。"))
        }
    }
    private func modelColumn(_ heading:String,_ rows:[AnnualYear.Model],_ total:Int)->some View {
        VStack(spacing:12){
            Text(L(heading)).font(.headline).foregroundStyle(gold)
            ForEach(rows.indices,id:\.self){i in
                let item=rows[i]
                let share=Double(item.count)/Double(max(1,total))
                VStack(spacing:10){
                    HStack {
                        Text(item.name ?? L("未识别模型")).lineLimit(1)
                        Spacer()
                        Text(item.count.formatted()).monospacedDigit()
                        Text(String(format:"%.1f%%",100*share)).foregroundStyle(gold)
                    }.font(.callout)
                    ProgressView(value:share).tint(i==0 ? gold:.blue)
                }.modifier(AnnualLift())
            }
        }.frame(maxWidth:.infinity)
    }
    private func models(_ y:AnnualYear)->some View {
        VStack(spacing:16){
            title("一路同行的模型")
            Text(L("这一年，记录到了 {0} 种模型。",y.modelCount))
            HStack(alignment:.top,spacing:22){
                modelColumn("请求次数",y.models,y.requests)
                modelColumn("Token 用量",y.tokenModels ?? [],y.input+y.output)
            }
        }.frame(maxWidth:940)
    }
    private func rankValue(_ r:AnnualYear.Item,_ metric:String)->String {
        switch metric {
        case "cost":return usd(r.usd)
        case "warm":return String(format:"%.2f%%",(r.rate ?? 0)*100)
        case "input":return r.input.formatted()
        case "output":return r.output.formatted()
        default:return r.requests.formatted()
        }
    }
    private func score(_ r:AnnualYear.Item,_ metric:String)->Double {
        switch metric {
        case "cost":return r.usd
        case "warm":return r.rate ?? 0
        case "input":return Double(r.input)
        case "output":return Double(r.output)
        default:return Double(r.requests)
        }
    }
    private func column(_ items:[AnnualYear.Item],_ index:Int,_ isChat:Bool)->some View {
        let metric=metrics[index]
        let peak=metric=="warm" ? 1.0 : max(0.000001,items.first.map{score($0,metric)} ?? 1.0)
        return VStack(alignment:.leading,spacing:18){
            HStack {
                Label(L(isChat ? "单个聊天":"项目"),systemImage:isChat ? "bubble.left":"folder").foregroundStyle(gold)
                Spacer()
                Text(L(metricLabels[index])).font(.caption)
            }.font(.headline)
            if items.isEmpty {Text(L("没有足够的可归属记录"))}
            ForEach(items.indices,id:\.self){i in
                let r=items[i]
                VStack(spacing:10){
                    HStack {
                        Text("0"+String(i+1)).italic().foregroundStyle(i==0 ? gold:Color.secondary)
                        Text(r.name).lineLimit(1).help(r.name)
                        Spacer()
                        Text(rankValue(r,metric)).monospacedDigit().foregroundStyle(i==0 ? gold:Color.white).fixedSize()
                    }
                    ProgressView(value:score(r,metric),total:peak).tint(i==0 ? gold:Color.blue)
                }.modifier(AnnualLift())
            }
        }.frame(width:346)
    }
    private func ranking(_ y:AnnualYear,_ index:Int)->some View {
        let metric=metrics[index]
        return VStack(spacing:28){
            title(titles[index])
            if metric=="single" {
                if y.single.isEmpty {Text(L("没有足够的可归属记录"))}
                ForEach(y.single.indices,id:\.self){i in
                    let r=y.single[i]
                    let detail=[r.date,r.time,r.model ?? "",r.project ?? ""].filter{!$0.isEmpty}.joined(separator:" · ")
                    HStack(spacing:16){
                        number("0"+String(i+1),22)
                        VStack(alignment:.leading,spacing:6){
                            Text(r.name ?? r.model ?? L("未归属记录")).lineLimit(1)
                            Text(detail).font(.caption).foregroundStyle(.secondary).lineLimit(1).help(detail)
                        }
                        Spacer()
                        number(usd(r.usd),22)
                    }.modifier(AnnualLift())
                    Divider()
                }
            }else{
                HStack(alignment:.top,spacing:22){
                    column(y.chats[metric] ?? [],index,true)
                    Divider().frame(height:200)
                    column(y.projects[metric] ?? [],index,false)
                }
            }
        }
    }
    private func cost(_ y:AnnualYear)->Double? {
        var sum=0.0
        for a in report?.accounts ?? [] where a.selected {
            guard let value=a.cost(y.year) else{return nil}
            sum+=value
        }
        return sum
    }
    private func bill(_ y:AnnualYear)->some View {
        let total=cost(y)
        let approx=report?.accounts.contains(where:{$0.selected && $0.estimate(y.year) != nil})==true
        return VStack(spacing:18){
            title("我「坑」了 OpenAI 多少钱？")
            Text(L("估算差额"))
            if let total,y.priced>0 {number(usd(y.usd-total),52)}
            else{Text(L(y.priced>0 ? "请先补全套餐价格":"暂无可计价的请求")).foregroundStyle(gold)}
            HStack{stat("按 API 单价估算",y.priced>0 ? usd(y.usd):"—");stat("按套餐计算",total.map{(approx ? "≈ ":"")+usd($0)} ?? "—")}
            Button(L("账号与套餐")){accounts=true}
        }
    }
    private func ticket(_ y:AnnualYear)->some View {
        VStack(spacing:20){
            title("下一站，明年见")
            HStack(spacing:24){
                VStack(spacing:24){
                    HStack {
                        Label("CODEX EXPRESS",systemImage:"tram.fill").tracking(2)
                        Spacer()
                        Text("✦ "+y.year).tracking(1)
                    }.font(.headline)
                    HStack {
                        Text(y.first.replacingOccurrences(of:"-",with:"."))
                        Spacer()
                        Text("············").foregroundStyle(night.opacity(0.45))
                        Spacer()
                        Text(y.last.replacingOccurrences(of:"-",with:"."))
                    }.font(.system(size:24,weight:.bold,design:.serif))
                    HStack {
                        ticketMetric(L("活跃天数"),String(y.days))
                        Spacer()
                        ticketMetric(L("请求数"),y.requests.formatted())
                        Spacer()
                        ticketMetric("Tokens",(y.input+y.output).formatted())
                    }
                    HStack(alignment:.firstTextBaseline,spacing:4){
                        Text("Context Manager").font(.callout).tracking(1).opacity(0.72)
                        Spacer()
                        Text(L("API 估价"))
                        Text(y.priced>0 ? "≈"+usd(y.usd):"—").font(.system(size:18,weight:.semibold,design:.serif))
                    }.padding(.top,14).overlay(alignment:.top){Rectangle().fill(night.opacity(0.28)).frame(height:1)}
                }
                Rectangle().fill(night.opacity(0.24)).frame(width:1,height:223)
                VStack(spacing:5){
                    Text(y.year).font(.system(size:32,weight:.bold,design:.serif)).italic()
                    Text(L("纪念车票")).tracking(2)
                    if let url=Bundle.main.url(forResource:"project-qr",withExtension:"png"),let image=NSImage(contentsOf:url){
                        let project = URL(string:"https://github.com/Fandy-ust/codex-context-control")!
                        Link(destination:project){
                            VStack(spacing:0){
                                Image(nsImage:image).resizable().frame(width:100,height:100).accessibilityHidden(true)
                                Text(L("扫码查看 GitHub 项目")).font(.caption).lineLimit(1).minimumScaleFactor(0.9)
                                    .foregroundStyle(night.opacity(0.86)).padding(.bottom,4)
                            }
                        }.buttonStyle(.plain).help(project.absoluteString)
                        .modifier(AnnualLift(scale:1.06))
                    }
                    Image(systemName:"barcode").resizable().frame(width:115,height:25)
                    Text("CX · "+String(format:"%06ld",y.requests)).tracking(2).font(.callout)
                }.frame(width:130)
            }.padding(.horizontal,30).padding(.vertical,18).foregroundStyle(night)
            .background(gold.gradient,in:RoundedRectangle(cornerRadius:18)).compositingGroup()
        }
    }
    private func ticketMetric(_ label:String,_ value:String)->some View {
        VStack(alignment:.leading,spacing:6){
            Text(label)
            Text(value).font(.system(size:20,design:.serif)).lineLimit(1).minimumScaleFactor(0.7)
        }
    }
}
