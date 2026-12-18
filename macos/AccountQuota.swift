import SwiftUI
import AppKit

func quotaSyncLabel(_ quota:QuotaState?,available:Bool)->String {
    guard let at=quota?.displayFallback?.updatedAt ?? quota?.updatedAt else{return L("等待 Codex 客户端同步")}
    let time=Date(timeIntervalSince1970:Double(at)/1000).formatted(date:.numeric,time:.standard)
    return L(available && quota?.presentationStale == false ? "已与 Codex 同步 · {0}" : "本地记录 · {0}",time)
}

func quotaPeriod(_ window:QuotaWindow)->String {
    guard let minutes=window.windowDurationMins else{return L("额度周期")}
    if minutes==10080{return L("每周")}
    if minutes%1440==0{return L("{0}天",minutes/1440)}
    if minutes%60==0{return L("{0}小时",minutes/60)}
    return L("{0}分钟",minutes)
}

func quotaCountdown(_ reset:Int,now:Date)->String {
    let seconds=max(0,Int(ceil(Double(reset)-now.timeIntervalSince1970)))
    if seconds==0{return L("等待额度刷新")}
    let days=seconds/86400,hours=seconds%86400/3600,minutes=seconds%3600/60
    if days>0{return L("还剩 {0}天 {1}小时",days,hours)}
    if hours>0{return L("还剩 {0}小时 {1}分",hours,minutes)}
    return L("还剩 {0}分 {1}秒",minutes,seconds%60)
}

func quotaCreditLabel(_ raw:String?)->String? {
    guard let raw,let value=Double(raw),value.isFinite,value>=0 else{return nil}
    let amount=value>0 && value<0.01 ? "<0.01":value.formatted(.number.precision(.fractionLength(0...2)).locale(Localization.locale))
    return "\(amount) credits"
}

struct QuotaAccountIdentity:View {
    let account:LocalQuotaAccount
    var body:some View {
        VStack(alignment:.leading,spacing:4){
            HStack{
                Text(account.label).fontWeight(.semibold).lineLimit(1).help(account.label)
                Spacer()
                Text(L(account.current ? "当前登录":"本机已保存")).font(.caption).foregroundStyle(.secondary)
            }
            HStack(spacing:8){
                if let plan=account.plan, !plan.isEmpty {Text(plan.prefix(1).uppercased()+String(plan.dropFirst()))}
                if let expiry=account.subscriptionExpiresAt {
                    let date=Date(timeIntervalSince1970:Double(expiry)/1000).formatted(.dateTime.year().month(.abbreviated).day().locale(Localization.locale))
                    Text(L("会员到期 · {0}",date))
                }else{Text(L("会员到期日暂不可用"))}
            }.font(.caption).foregroundStyle(.secondary)
        }
    }
}

struct SavedQuotaAccounts:View {
    let accounts:[LocalQuotaAccount]
    let pool:String
    var body:some View {
        if !accounts.isEmpty {
            VStack(alignment:.leading,spacing:12){
                Text(L("其他本机账号")).font(.headline)
                ForEach(accounts){account in
                    VStack(alignment:.leading,spacing:8){
                        QuotaAccountIdentity(account:account)
                        if let bucket=account.buckets.first(where:{$0.id==pool}) ?? account.buckets.first {
                            HStack(spacing:12){
                                let windows=[bucket.primary,bucket.secondary].compactMap{$0}.sorted{($0.windowDurationMins ?? Int.max)<($1.windowDurationMins ?? Int.max)}
                                ForEach(Array(windows.enumerated()),id:\.offset){_,window in
                                    Text(quotaPeriod(window)).foregroundStyle(.secondary)
                                    Text(L("剩余 {0}%",Int(window.remainingPercent.rounded()))).monospacedDigit().fontWeight(.medium)
                                }
                                if bucket.unlimitedCredits == true {Text(L("额外额度不限量"))}
                                else if let balance=bucket.creditBalance {Text(L("额外额度：{0}",balance))}
                                else if bucket.hasCredits == true {Text(L("额外额度可用"))}
                            }.font(.caption)
                            if let updatedAt=account.updatedAt {
                                let date=Date(timeIntervalSince1970:Double(updatedAt)/1000).formatted(date:.numeric,time:.standard)
                                Text(L("本地记录 · {0}",date)).font(.caption2).foregroundStyle(.secondary)
                            }
                        }else{Text(L("尚无本机额度记录")).font(.caption).foregroundStyle(.secondary)}
                    }.padding(12).frame(maxWidth:.infinity,alignment:.leading)
                        .background(.white.opacity(0.04),in:RoundedRectangle(cornerRadius:10))
                }
            }
        }
    }
}

struct AccountQuotaSection:View {
    @ObservedObject var model:Controller
    var showsLocalAccount=false
    private var quota:QuotaState? {showsLocalAccount && model.quota?.localQuotaMatchesCurrent==false ? nil:model.quota}
    private var selectedQuota:QuotaBucket? {quota?.displayBuckets.first{$0.id==model.selectedQuotaID} ?? quota?.displayBuckets.first}
    private var windows:[QuotaWindow] {[selectedQuota?.primary,selectedQuota?.secondary].compactMap{$0}.sorted{($0.windowDurationMins ?? Int.max)<($1.windowDurationMins ?? Int.max)}}
    var body:some View {
        TimelineView(.periodic(from:.now,by:1)){timeline in content(now:timeline.date)}
    }
    private func content(now:Date)->some View {
        VStack(alignment:.leading,spacing:8){
            HStack(spacing:6){Image(systemName:"bolt.fill");Text(L("账户额度")).fontWeight(.medium);Spacer();if !showsLocalAccount {Text(quotaSyncLabel(quota,available:model.serviceAvailable)).font(.caption2).lineLimit(1).minimumScaleFactor(0.8)};if model.quotaRefreshing{ProgressView().controlSize(.mini)};Button{Task{await model.refreshQuota()}} label:{Image(systemName:"arrow.clockwise")}.buttonStyle(.plain).disabled(model.quotaRefreshing).help(L("刷新额度"))}.font(.system(size:12)).foregroundStyle(.secondary)
            if showsLocalAccount,let account=model.quota?.localAccounts?.first(where:{$0.current}) {QuotaAccountIdentity(account:account)}
            if showsLocalAccount {Text(quotaSyncLabel(quota,available:model.serviceAvailable)).font(.caption2).foregroundStyle(.secondary)}
            if (quota?.displayBuckets.count ?? 0)>1 {
                Picker(L("额度类型"),selection:$model.selectedQuotaID){ForEach(quota?.displayBuckets ?? []){bucket in Text(bucket.name).tag(bucket.id)}}.labelsHidden()
            }
            if windows.isEmpty && selectedQuota?.creditBalance == nil && selectedQuota?.hasCredits != true && selectedQuota?.unlimitedCredits != true {
                Text(L(model.quotaRefreshing || quota?.loading == true ? "正在读取额度…":"额度暂不可用")).font(.system(size:12)).foregroundStyle(.secondary)
            } else if !showsLocalAccount {
                HStack(spacing:14){
                    ForEach(Array(windows.enumerated()),id:\.offset){_,window in
                        VStack(alignment:.leading,spacing:4){
                            HStack {
                                Text(quotaPeriod(window)).foregroundStyle(.secondary)
                                Spacer()
                                Text(String(Int(window.remainingPercent.rounded()))+"%").monospacedDigit().bold()
                            }
                            ProgressView(value:min(100,max(0,window.remainingPercent)),total:100)
                                .progressViewStyle(.linear).tint(window.remainingPercent<5 ? Color.red:window.remainingPercent<20 ? Color.orange:PanelStyle.blue)
                            if let reset=window.resetsAt {
                                HStack(spacing:4){
                                    Text(Date(timeIntervalSince1970:Double(reset)),format:.dateTime.month(.twoDigits).day().hour().minute())
                                    Spacer(minLength:0)
                                    Text(quotaCountdown(reset,now:now))
                                }.font(.caption2).monospacedDigit().foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.7)
                            }
                        }.frame(maxWidth:.infinity)
                    }
                }.font(.system(size:11))
            } else {
                ForEach(Array(windows.enumerated()),id:\.offset){_,window in
                    HStack(alignment:.firstTextBaseline,spacing:8){
                        Text(quotaPeriod(window)).foregroundStyle(.secondary)
                        Text(L("剩余 {0}%",Int(window.remainingPercent.rounded()))).monospacedDigit().fontWeight(.medium)
                            .foregroundStyle(window.remainingPercent<5 ? Color.red:window.remainingPercent<20 ? .yellow:.primary)
                        Spacer()
                        if let reset=window.resetsAt{VStack(alignment:.trailing,spacing:2){Text(Date(timeIntervalSince1970:Double(reset)),format:.dateTime.month(.abbreviated).day().hour().minute());Text(quotaCountdown(reset,now:now)).monospacedDigit()}.font(.system(size:10)).foregroundStyle(.secondary).help(L("重置时间"))}
                    }.font(.system(size:12))
                }
            }
            if selectedQuota?.unlimitedCredits == true{Text(L("额外额度不限量")).font(.system(size:11)).foregroundStyle(.secondary)}
            else if selectedQuota?.hasCredits == true && selectedQuota?.creditBalance == nil{Text(L("额外额度可用")).font(.system(size:11)).foregroundStyle(.secondary)}
            if let credit=quotaCreditLabel(selectedQuota?.creditBalance), showsLocalAccount || Double(selectedQuota?.creditBalance ?? "") != 0 {Text(credit).font(.system(size:11)).monospacedDigit().foregroundStyle(.secondary)}
        }.padding(10).frame(maxWidth:.infinity,alignment:.leading).background(.primary.opacity(0.035),in:RoundedRectangle(cornerRadius:9)).padding(.horizontal,4)
    }
}
