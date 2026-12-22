import SwiftUI
import AppKit

struct Budget: Decodable,Equatable { let window:Int;let compact:Int;let reserve:Int;let retainedFloor:Int;let revision:Int;let enabled:Bool? }
struct Usage: Decodable,Equatable { let totalTokens:Int }
struct QuotaActivationState:Decodable,Equatable {
    struct Config:Decodable,Equatable {let notificationsEnabled:Bool?;let creditsNotificationsEnabled:Bool?;let stopOnCreditsEnabled:Bool?;let creditsTrigger:String?;let weeklyEnabled:Bool;let scheduledAt:Double?;let toleranceMinutes:Int;let scheduleMode:String?;let scheduleTime:String?}
    struct Job:Decodable,Equatable {let status:String;let attempts:Int;let message:String?}
    struct Recommendation:Decodable,Equatable {let sampleCount:Int;let leadHours:Double?;let consumptionHours:Double?;let leadMinHours:Double?;let leadMaxHours:Double?}
    struct CreditsProtection:Decodable,Equatable {
        struct Result:Decodable,Equatable {let status:String;let message:String;let targeted:Int?;let failed:Int?}
        let event:QuotaResetEvent?;let result:Result?;let busy:Bool
    }
    let config:Config;let job:Job?;let busy:Bool;let recommendation:Recommendation?;let creditsProtection:CreditsProtection?
}

struct QuotaResetEvent:Decodable,Equatable {
    let id:String
    let at:Double
    let deliverAfter:Double
    let roles:[String]
}

struct Metadata: Decodable,Equatable { let max_context_window:Int?;let effective_context_window_percent:Int?;let context_ceiling:Int?;let context_compact_ceiling:Int?;let context_catalog_ready:Bool? }
struct CompensationDetails:Decodable,Equatable {let enabled:Bool;let status:String;let extraTokens:Int;let targetWindow:Int?;let runtimeWindow:Int?;let message:String?}
struct CompensationState:Decodable,Equatable {let enabled:Bool;let pending:Bool;let message:String}
struct ResponseSpeed:Decodable,Equatable {let tokensPerSecond:Double;let direction:String?;let samples:[Double?]?}
struct Chat: Identifiable, Decodable,Equatable {
    let id:String;let name:String?;let model:String?;var effort:String?=nil;let cwd:String?;let status:String?
    var turnId:String?=nil
    let connected:Bool;let ambiguous:Bool;let phase:String?;let message:String?
    let taskQueueSupported:Bool?;let taskQueueRestartRequired:Bool?
    var queueRestartRequired:Bool{taskQueueRestartRequired == true || (connected && taskQueueSupported == false)}
    let ephemeral:Bool?;let canAcceptDirectInput:Bool?;let threadSource:String?;let lastActivityAt:Int?;let lastStartedAt:Int?;let lastCompletedAt:Int?
    let observedWindow:Int?;let expectedWindow:Int?;var lastUsage:Usage?;let freshUsage:Bool?;let revision:Int?
    let policy:Budget?;let modelMetadata:Metadata?;let compensation:CompensationDetails?;let responseSpeed:ResponseSpeed?
    var title:String { if let name,!name.isEmpty{return name};if let cwd{return URL(fileURLWithPath:cwd).lastPathComponent};return String(id.prefix(12)) }
    var canCompact:Bool {connected && !ambiguous && status=="idle" && ephemeral != true && canAcceptDirectInput != false && !["compacting","reloading","extension_pending"].contains(phase ?? "")}
    var targetWindow:Int? {
        guard let policy,policy.enabled != false,let percent=modelMetadata?.effective_context_window_percent,(1...100).contains(percent) else{return nil}
        return policy.window*percent/100
    }
    var displayedContextWindow:Int? {
        guard let c=compensation,c.enabled,c.status=="active",c.runtimeWindow==observedWindow,let target=c.targetWindow,target>0 else{return observedWindow}
        return target
    }
    var windowConfirmed:Bool {connected && freshUsage==true && phase=="confirmed" && revision==policy?.revision && observedWindow != nil && observedWindow==expectedWindow && (observedWindow==targetWindow || (compensation?.status=="active" && compensation?.targetWindow==targetWindow && compensation?.runtimeWindow==observedWindow))}
    var observedWindowTitle:String {
        if windowConfirmed{return L("已确认可用窗口")}
        if !connected || freshUsage != true{return L("上次读回窗口（待更新）")}
        return phase=="mismatch" ? L("运行时读回窗口（与目标不符）"):L("最近读回窗口")
    }
}
struct RuntimeFixState:Decodable,Equatable {let enabled:Bool;let available:Bool;let compatible:Bool;let baseVersion:String;let originalVersion:String?;let activeCount:Int;let pending:Bool;let message:String}
struct NewChatDefaultsState:Decodable,Equatable {let usableWindow:Int;let compact:Int;let revision:Int}
struct ContextExtensionState:Decodable,Equatable {let enabled:Bool;let effective:Bool;let pending:Bool;let activeCount:Int;let connectedCount:Int;let compatible:Bool;let available:Bool;let message:String}
struct NewChatDefaultsLimits:Decodable,Equatable {let maximumUsableWindow:Int;let effectivePercent:Int;let extended:Bool}
struct ContextReminderFrequency:Codable,Equatable {var minIntervalSeconds:Int;var intervalSeconds:Int;var toolCalls:Int;var growthTokens:Int;var maxIntervalSeconds:Int}
struct ContextReminderConfig:Codable,Equatable {var prompt:String;var template:String;var frequency:ContextReminderFrequency}
struct ContextReminderDefaults:Decodable {let config:ContextReminderConfig}
struct ContextReminderPreview:Decodable {let text:String}
struct ContextDevelopmentNotifications:Decodable {
    struct Event:Decodable {let kind:String;let id:String?;let at:Double?;let state:String?;let trigger:String?;let delivery:String?;let planner:String?;let plannerTruncated:Bool?;let growth:Int?;let window:Int?;let compact:Int?;let waiting:Bool?;let used:Int?;let includePrompt:Bool?;let milestone:Int?;let source:String?;let turnId:String?;let operationId:String?;let nativeTrigger:String?;let usageAgeMs:Int?;let sameTurn:Bool?;let runtimeCompact:Int?;let model:String?
        var logTitle:String{
            if let milestone{return L("压缩阈值 {0}% 提醒",milestone)}
            switch kind {
            case "protection":return L("95% 上下文保护")
            case "native-compaction":return L("运行时已压缩")
            case "hook-error":return L("上下文提醒 Hook 执行失败")
            case "expand":return L("扩容请求")
            case "compact":return L("原生压缩请求")
            default:return L(includePrompt==true ? "完整 Context Planner + 状态":"上下文状态")
            }
        }
        var logDetail:String{
            let triggers=["UserPromptSubmit":"提交消息","PostCompact":"压缩后","first":"首次工具回调","settings":"设置已更新","state":"状态变化","growth":"上下文增量","calls":"工具调用次数","interval":"达到最长间隔"]
            let states=["accepted":"已接受","waiting_for_idle":"等待空闲","executing":"执行中","awaiting_readback":"等待读回","confirmed":"已确认","completed":"已完成","failed":"失败","blocked":"暂缓","cancelled":"已取消","superseded":"已被替代","expired":"已过期","outcome_unknown":"结果未知","protection_deferred":"续接条件不足，未停止","interrupting":"正在停止当前轮次","interrupted":"已停止当前轮次","interrupt_rejected":"停止请求被拒绝","interrupt_unconfirmed":"停止结果未知","resumed":"已在原聊天续接","continuation_cancelled":"已取消续接","continuation_rejected":"续接请求被拒绝","continuation_unconfirmed":"续接结果未知"]
            let detail=kind=="expand" ? L("目标窗口 {0} · 压缩阈值 {1}",window?.formatted() ?? "—",compact?.formatted() ?? "—") : ["reminder","protection","native-compaction"].contains(kind) ? L("估计 {0} tokens",used?.formatted() ?? "—") : ""
            let sources=["manager":"由 Context Manager 请求","manager_button":"App 手动压缩按钮","manager_cli":"Context Manager CLI","manager_queue_command":"队列压缩指令","manager_queue_guard":"队列提交前保护","manager_input_guard":"发送前容量保护","manager_accounting":"轮次结束用量保护"]
            let compactionSource=nativeTrigger=="auto" ? "Codex 自动压缩" : sources[source ?? ""] ?? (nativeTrigger=="manual" ? "Codex 手动压缩":"来源未标明")
            let meta=kind=="native-compaction" ? L(compactionSource) : trigger=="growth" ? L("上下文增量 +{0} tokens",growth?.formatted() ?? "—") : L(triggers[trigger ?? ""] ?? states[state ?? ""] ?? "")
            let received=delivery=="accepted" ? L("Codex 已接收") : delivery=="returned" ? L("已返回给 Codex，未收到确认") : ""
            let summary=[meta,detail,received].filter{!$0.isEmpty}.joined(separator:" · ")
            guard kind=="native-compaction" else{return summary}
            let evidence=[nativeTrigger != nil ? L("来源由 PostCompact 确认"):nil,model,
                          compact.map{L("管理阈值 {0}",$0.formatted())},
                          runtimeCompact.map{L("原生阈值 {0}",$0.formatted())},
                          window.map{L("读回窗口 {0}",$0.formatted())},
                          usageAgeMs.map{L(sameTurn==true ? "本轮采样，距压缩记录约 {0} 秒":"其他轮次采样，距压缩记录约 {0} 秒",$0/1000)},
                          turnId.map{L("轮次 {0}",$0)},operationId.map{L("操作 {0}",$0)}].compactMap{$0}
            return evidence.isEmpty ? summary : summary+"\n"+evidence.joined(separator:" · ")
        }
        var message:String?{
            switch kind {
            case "expand":return L("CLI 已请求扩容：目标窗口 {0}，压缩阈值 {1}。",window?.formatted() ?? "—",compact?.formatted() ?? "—")
            case "compact":return L(waiting==true ? "CLI 已请求压缩：等待聊天空闲。":"CLI 已请求原生压缩。")
            case "reminder":return L(includePrompt==true ? "已发送 Context Planner 和状态（估计 {0} tokens）。":"已发送上下文状态（估计 {0} tokens）。",used?.formatted() ?? "—")
            default:return nil
            }
        }
    }
    let events:[Event]
}
struct HookTrustState:Decodable,Equatable {
    let state:String
    let blocked:Bool
    let events:[String]
    let message:String
    let stop:String?
}
struct ContextRemindersState:Decodable,Equatable {let trust:HookTrustState?;let enabled:Bool;let phase:String;let message:String;let error:String?;let config:ContextReminderConfig?;let revision:Int?;let placeholders:[String]?;let enabledChatIds:[String]?;let allChats:Bool?;let excludedChatIds:[String]?;let operationNotifications:Bool?;let hasOperationNotifications:Bool?
    func manages(_ id:String)->Bool{enabled && (allChats==true ? excludedChatIds?.contains(id) != true : enabledChatIds?.contains(id)==true)}
}
struct UpdateState:Decodable,Equatable {let currentVersion:String;let available:Bool;let version:String?;let phase:String;let error:String?;let retryAt:Int?
    let transfer:String?
    let stage:String?
    let downloaded:Int?
    let total:Int?
    let finishedAt:Double?
    var active:Bool {["downloading","installing"].contains(phase)}
    func forDesktop(_ version:String)->UpdateState {UpdateState(currentVersion:version,available:available && newerProductVersion(self.version,than:version),version:self.version,phase:phase,error:error,retryAt:retryAt,transfer:transfer,stage:stage,downloaded:downloaded,total:total,finishedAt:finishedAt)}
}
struct QuotaWindow:Decodable,Equatable {let usedPercent:Double;let remainingPercent:Double;let windowDurationMins:Int?;let resetsAt:Int?}
struct QuotaBucket:Decodable,Equatable,Identifiable {let id:String;let name:String;let primary:QuotaWindow?;let secondary:QuotaWindow?;let hasCredits:Bool?;let unlimitedCredits:Bool?;let creditBalance:String?}
struct CreditBaseline:Decodable,Equatable {let last:Double;let baseline:Double}
struct QuotaAccount:Decodable,Equatable,Identifiable {var id:String{scope};let scope:String;let label:String?;let current:Bool;let showQuota:Bool?;let loginId:String?;let awaitingQuota:Bool?;let remote:Bool?;let sourceName:String?;let buckets:[QuotaBucket];let updatedAt:Int?;let creditBaselines:[String:CreditBaseline?]?}
struct LocalQuotaAccount:Decodable,Equatable,Identifiable {let id:String;let label:String;let plan:String?;let subscriptionExpiresAt:Int?;let current:Bool;let buckets:[QuotaBucket];let updatedAt:Int?}
struct QuotaDisplayFallback:Decodable,Equatable {let buckets:[QuotaBucket];let creditBaselines:[String:CreditBaseline?];let updatedAt:Int?}
struct QuotaSidebarSnapshot:Decodable,Equatable {let accounts:[QuotaAccount]}
struct QuotaState:Decodable,Equatable {let sidebarView:QuotaSidebarSnapshot?;let accounts:[QuotaAccount]?;let localAccounts:[LocalQuotaAccount]?;let localQuotaMatchesCurrent:Bool?;let accountSwitchBusy:Bool?;let resetNotification:QuotaResetEvent?;let creditBaselines:[String:CreditBaseline?]?;let buckets:[QuotaBucket];let updatedAt:Int?;let loading:Bool;let stale:Bool;let displayStale:Bool?;let error:String?;let displayFallback:QuotaDisplayFallback?;var presentationStale:Bool {displayStale ?? stale};var displayBuckets:[QuotaBucket]{buckets.isEmpty ? displayFallback?.buckets ?? [] : buckets}}
struct ControlCapabilities:Decodable {let visibleBudget:Bool?;let quotaAnalytics:Bool?;let creditBaseline:Bool?}
struct SidebarProject:Decodable,Equatable,Identifiable {let id:String;let name:String;let roots:[String];let threadIds:[String]}
struct ChatSidebar:Decodable,Equatable {let projects:[SidebarProject];let standaloneThreadIds:[String]}
struct ChatCatalog:Decodable {let revision:String;let threads:[Chat];let sidebar:ChatSidebar}
struct InterruptedChat:Decodable,Equatable,Identifiable {
    let id:String,turnId:String,name:String,at:Double,busy:Bool,error:String?
}
struct QuotaReserveState:Decodable,Equatable {
    let interrupted:[InterruptedChat]?
    let autoResume:Bool?
    struct Period:Decodable,Equatable,Identifiable {
        let key:String,reset:Int,known:Bool,paused:Bool,hit:Bool
        var id:String {key}
    }
    let enabled:Bool,force:Bool,five:Int,week:Int,reached:Bool,blocked:Bool
    let skippedChats:[String]?
    let periods:[Period]
    let stopRunning:Bool,pending:Bool,bypass:Bool,until:Int,login:String?
}

struct RuntimeState: Decodable {let quotaReserve:QuotaReserveState?;let costPricingMode:String?;let chatCatalog:ChatCatalog?;let quotaActivation:QuotaActivationState?;let taskQueues:TaskQueuesState?;let queueModels:[QueueModel]?;let apiVersion:Int?;let capabilities:ControlCapabilities?;let quota:QuotaState?;let update:UpdateState?;let version:String;let bridgeCount:Int;let threads:[Chat];let sidebar:ChatSidebar?;let runtimeFix:RuntimeFixState?;let contextCeilingPending:Bool?;let newChatDefaults:NewChatDefaultsState?;let newChatDefaultsPending:Bool?;let contextExtension:ContextExtensionState?;let contextReminders:ContextRemindersState?;let compactionCompensation:CompensationState?;let newChatDefaultsLimits:NewChatDefaultsLimits?}
struct Connection: Decodable {let port:Int;let token:String}
struct DesktopSettings: Decodable {let desktopExecutable:String}
struct ServiceSettings: Decodable {let node:String}

@MainActor final class Controller: ObservableObject {
    @Published var languageSelection=Localization.choice
    @Published var languageRevision=0
    @Published var globalShortcut="Control+Shift+M"
    @Published var globalShortcutEnabled=true
    @Published var globalShortcutRegistered=false
    @Published var globalShortcutError:String?
    var onGlobalShortcutChange:((String,Bool)->(registered:Bool,error:String?))?
    var onGlobalShortcutRecording:((Bool)->Void)?
    private var languageObservers:[NSObjectProtocol]=[]
    init(){
        for name in [Localization.didChange,Notification.Name.NSSystemTimeZoneDidChange] {
            languageObservers.append(NotificationCenter.default.addObserver(forName:name,object:nil,queue:.main){[weak self] _ in
                Task{@MainActor [weak self] in self?.languageSelection=Localization.choice;self?.languageRevision+=1}
            })
        }
    }
    deinit{for observer in languageObservers{NotificationCenter.default.removeObserver(observer)}}
    func setLanguage(_ value:LanguageChoice){do{try Localization.setChoice(value)}catch{notice=L("无法保存语言设置：{0}",error.localizedDescription)}}
    @Published var showSpeedSummary=true
    func setSpeedSummary(_ enabled:Bool){
        let url=home.appendingPathComponent("ui-settings.json")
        do{
            try FileManager.default.createDirectory(at:home,withIntermediateDirectories:true)
            var settings:[String:Any]=[:]
            if FileManager.default.fileExists(atPath:url.path){
                settings=try JSONSerialization.jsonObject(with:Data(contentsOf:url)) as? [String:Any] ?? [:]
            }
            settings["showSpeedSummary"]=enabled
            try JSONSerialization.data(withJSONObject:settings,options:[.sortedKeys]).write(to:url,options:.atomic)
            showSpeedSummary=enabled
        }catch{notice=error.localizedDescription}
    }
    func loadGlobalShortcutSettings(){
        if let data=try? Data(contentsOf:home.appendingPathComponent("ui-settings.json")),let settings=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any]{
            showSpeedSummary=settings["showSpeedSummary"] as? Bool ?? true
        }
        let url=home.appendingPathComponent("ui-settings.json")
        guard let data=try? Data(contentsOf:url),let root=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any],let saved=root["shortcut"] as? [String:Any] else{return}
        globalShortcut=saved["accelerator"] as? String ?? "Control+Shift+M"
        globalShortcutEnabled=(saved["enabled"] as? Bool) ?? true
    }
    func saveGlobalShortcutSettings(_ accelerator:String,enabled:Bool)->Bool {
        let trimmed=accelerator.trimmingCharacters(in:.whitespacesAndNewlines),nextEnabled=enabled && !trimmed.isEmpty
        let next=nextEnabled ? GlobalShortcutManager.normalized(trimmed) ?? trimmed:trimmed
        let previous=(globalShortcut,globalShortcutEnabled)
        let result=onGlobalShortcutChange?(next,nextEnabled) ?? (false,L("无法注册系统快捷键"))
        guard !nextEnabled || result.registered else{globalShortcutError=result.error ?? L("快捷键已被占用，请选择其他组合");return false}
        let url=home.appendingPathComponent("ui-settings.json")
        do {
            try FileManager.default.createDirectory(at:home,withIntermediateDirectories:true)
            var root=(try? JSONSerialization.jsonObject(with:Data(contentsOf:url))) as? [String:Any] ?? [:]
            root["version"]=(root["version"] as? Int) ?? 1
            var shortcut=root["shortcut"] as? [String:Any] ?? [:]
            shortcut["accelerator"]=next;shortcut["enabled"]=nextEnabled;root["shortcut"]=shortcut
            let data=try JSONSerialization.data(withJSONObject:root,options:[.sortedKeys]);try data.write(to:url,options:.atomic)
            globalShortcut=next;globalShortcutEnabled=nextEnabled;globalShortcutRegistered=result.registered;globalShortcutError=nil
            return true
        } catch {
            let restored=onGlobalShortcutChange?(previous.0,previous.1);globalShortcutRegistered=restored?.registered ?? false
            globalShortcutError=L("设置保存失败：{0}",error.localizedDescription);return false
        }
    }
    @Published var queueModels:[QueueModel]=[]
    @Published var queueTaskEditID:String?
    @Published var missingModels:[String]=[]
    @Published var refreshingModels=false
    private var nextModelCheck=Date.distantPast
    private var modelCheckRunning=false
    let quotaResetNotifier=QuotaResetNotifier()
    let creditsNotifier=QuotaResetNotifier(key:"credits-notification-delivered")
    @Published var quotaReserve:QuotaReserveState?
    @Published var reserveError:String?
    private var reserveSave:Task<Void,Never>?
    func addInterrupted(){
        guard let id=selected?.id else{return}
        Task {
            do {
                let data=try await api(ControlAPI.quotaActivation,body:["action":"add-interrupted","id":id])
                quotaReserve=try JSONDecoder().decode(QuotaReserveState.self,from:data)
                reserveError=nil
            } catch {reserveError=error.localizedDescription}
        }
    }
    func interruptSelected(){
        guard let chat=selected,let turn=chat.turnId else{return}
        Task {
            do {
                let data=try await api(ControlAPI.quotaActivation,body:["action":"interrupt-selected","id":chat.id,"turnId":turn])
                quotaReserve=try JSONDecoder().decode(QuotaReserveState.self,from:data)
                reserveError=nil
            } catch {reserveError=error.localizedDescription}
        }
    }
    func continueChats(_ rows:[InterruptedChat],dismiss:Bool=false){
        let login=quotaReserve?.login ?? ""
        let items=rows.map{["id":$0.id,"turnId":$0.turnId]}
        Task {
            do {
                let data=try await api(ControlAPI.quotaActivation,body:["action":"interrupted","items":items,"login":login,"dismiss":dismiss])
                quotaReserve=try JSONDecoder().decode(QuotaReserveState.self,from:data)
                reserveError=nil
            } catch {reserveError=error.localizedDescription}
        }
    }
    func setReserve(_ key:String,_ value:Any,reset:Int=0,threadId:String=""){
        let login=quotaReserve?.login ?? ""
        let previous=reserveSave
        reserveSave=Task {
            await previous?.value
            do {
                let data=try await api(ControlAPI.quotaActivation,body:["action":"reserve","key":key,"value":value,"reset":reset,"login":login,"threadId":threadId])
                quotaReserve=try JSONDecoder().decode(QuotaReserveState.self,from:data)
                reserveError=nil
            } catch {reserveError=error.localizedDescription}
        }
    }
    @Published var quotaActivation:QuotaActivationState?
    @Published var taskQueues:TaskQueuesState?
    @Published var queueDetailID:String?
    private var cachedCatalog:ChatCatalog?
    private var cachedUsage:[String:Usage]=[:]
    @Published var chats:[Chat]=[]
    @Published var sidebar:ChatSidebar?
    @Published var selectedID:String?
    @Published var showQuotaAnalytics=false
    @Published var supportsQuotaAnalytics=false
    @Published var appVersion=Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "—"
    @Published var updateState:UpdateState? {
        didSet {
            guard !preparingUpdate,let state=updateState else{return}
            if state.active && oldValue?.active != true && !checkingUpdates {updateFailure=nil;showUpdatePanel()}
            if (state.phase=="installed" || state.phase=="cancelled") && (oldValue?.active==true || Date().timeIntervalSince1970-(state.finishedAt ?? 0)/1000 < 15) {
                if oldValue==nil && !checkingUpdates {showUpdatePanel()}
                Task { [weak panel=updatePanel] in
                    try? await Task.sleep(nanoseconds:3_500_000_000)
                    panel?.orderOut(nil)
                }
            }
            if state.phase=="error" && oldValue?.active==true {showUpdatePanel()}
        }
    }
    @Published var preparingUpdate=false
    @Published var updateFailure:String?
    private var updatePanel:NSPanel?
    func updateCommand(_ command:String){
        guard let transfer=updateState?.transfer,updateState?.phase=="downloading" else{return}
        do {try (transfer+":"+command).write(to:home.appendingPathComponent("updates.json.control"),atomically:true,encoding:.utf8)}
        catch {notice=error.localizedDescription}
    }
    func showUpdatePanel(){
        let panel=NSPanel(contentRect:NSRect(x:0,y:0,width:360,height:208),styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        panel.level = .floating
        panel.isMovableByWindowBackground=true
        panel.hidesOnDeactivate=false
        panel.isOpaque=false
        panel.backgroundColor = .clear
        panel.hasShadow=true
        panel.contentView=NSHostingView(rootView:UpdateProgressCard(model:self){[weak panel] in panel?.orderOut(nil)})
        panel.center()
        updatePanel?.orderOut(nil)
        updatePanel=panel
        panel.orderFrontRegardless()
    }
    @Published var checkingUpdates=false
    @Published var quota:QuotaState?
    @Published var quotaRefreshing=false
    @Published var costPricingMode="api"
    @Published var selectedQuotaID="codex"
    var selectedQuota:QuotaBucket? {quota?.displayBuckets.first{$0.id==selectedQuotaID} ?? quota?.displayBuckets.first}
    var selectedCreditBaseline:CreditBaseline? {guard let id=selectedQuota?.id,let entries=quota?.displayFallback?.creditBaselines ?? quota?.creditBaselines,let value=entries[id] else{return nil};return value}
    @Published var supportsVisibleBudget=false
    @Published var bridgeCount=0
    @Published var contextCeilingPending=false
    @Published var compactionCompensation:CompensationState?
    @Published var changingCompensation=false
    @Published var contextExtension:ContextExtensionState?
    @Published var contextReminders:ContextRemindersState?
    @Published private(set) var changingChatContextReminders=false
    @Published var changingContextReminders=false
    @Published var changingContextExtension=false
    @Published var newChatDefaultsLimits:NewChatDefaultsLimits?
    @Published var newChatDefaults:NewChatDefaultsState?
    @Published var newChatDefaultsPending=false
    @Published var serviceAvailable=false
    @Published private(set) var initialStatePending=true
    @Published var menuHeightLimit:CGFloat=560
    @Published var runtimeFix:RuntimeFixState?
    @Published var changingRuntimeFix=false
    @Published var notice=L("正在读取本地状态…")
    @Published private(set) var windowK=400.0
    @Published private(set) var compactK=360.0
    private var ratioNumerator=90
    private var ratioDenominator=100
    @Published var reserve="16K" {didSet{budgetEdited=true}}
    @Published var floor="0" {didSet{budgetEdited=true}}
    @Published var working=false
    private var editingRevision=0
    private var budgetEdited=false
    var menuDragInProgress=false
    private var refreshing=false
    private var pendingMetadataID:String?
    var selected:Chat? {chats.first{$0.id==selectedID}}
    var waitingForModel:Bool {pendingMetadataID != nil && pendingMetadataID==selectedID}
    var home:URL {
        if let custom=ProcessInfo.processInfo.environment["CONTEXT_CONTROL_HOME"] {return URL(fileURLWithPath:custom)}
        return FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/CodexContextControl")
    }
    func api(_ route:String,body:[String:Any]?=nil) async throws -> Data {
        let connection=try JSONDecoder().decode(Connection.self,from:Data(contentsOf:home.appendingPathComponent("connection.json")))
        var request=URLRequest(url:URL(string:"http://127.0.0.1:\(connection.port)\(route)")!)
        request.setValue("Bearer \(connection.token)",forHTTPHeaderField:"Authorization")
        request.timeoutInterval=[ControlAPI.quotaAnalytics,ControlAPI.refreshCodexModels].contains(route) ? 60:30
        if let body {request.httpMethod="POST";request.setValue("application/json",forHTTPHeaderField:"Content-Type");request.httpBody=try JSONSerialization.data(withJSONObject:body)}
        let (data,response)=try await URLSession.shared.data(for:request)
        guard (response as? HTTPURLResponse)?.statusCode==200 else {
            let object=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any]
            throw NSError(domain:"ContextControl",code:1,userInfo:[NSLocalizedDescriptionKey:L(object?["error"] as? String ?? "本地服务暂时不可用")])
        }
        return data
    }
    func refresh() async {
        if refreshing || menuDragInProgress{return}
        refreshing=true
        defer {
            refreshing=false
            if initialStatePending{initialStatePending=false}
        }
        do {let state=try JSONDecoder().decode(RuntimeState.self,from:await api(ControlAPI.hotState,body:["selectedIds":[selectedID,queueDetailID].compactMap{$0},"includeCatalog":true,"catalogRevision":cachedCatalog?.revision ?? ""]))
            guard !menuDragInProgress else{return}
            supportsVisibleBudget=state.capabilities?.visibleBudget == true;supportsQuotaAnalytics=state.capabilities?.quotaAnalytics == true
            let pricingMode=state.costPricingMode ?? "api"
            if costPricingMode != pricingMode{costPricingMode=pricingMode}
            if quota != state.quota{acceptQuota(state.quota)}
            let desktopUpdate=state.update?.forDesktop(appVersion)
            if updateState != desktopUpdate{updateState=desktopUpdate;if updateState?.phase=="installed"{notice=L("更新已安装，请重开 Codex")}else if updateState?.phase=="error",let error=updateState?.error{notice=L("更新失败：{0}",error)}}
            if quotaReserve != state.quotaReserve {quotaReserve=state.quotaReserve}
            if quotaActivation != state.quotaActivation{quotaActivation=state.quotaActivation}
            quotaResetNotifier.observe(state.quota?.resetNotification,enabled:state.quotaActivation?.config.notificationsEnabled != false,stale:state.quota?.stale != false)
            creditsNotifier.observe(state.quotaActivation?.creditsProtection?.event,enabled:state.quotaActivation?.config.creditsNotificationsEnabled != false,stale:state.quota?.stale != false)
            if taskQueues != state.taskQueues{taskQueues=state.taskQueues}
            if queueModels != (state.queueModels ?? []){queueModels=state.queueModels ?? []}
            if let catalog=state.chatCatalog{cachedCatalog=catalog}
            for chat in state.threads{if let usage=chat.lastUsage{cachedUsage[chat.id]=usage}}
            var merged=Dictionary((cachedCatalog?.threads ?? []).map{row in var chat=row;if let usage=cachedUsage[row.id]{chat.lastUsage=usage};return (chat.id,chat)},uniquingKeysWith:{first,_ in first})
            for chat in state.threads{merged[chat.id]=chat}
            let display=(cachedCatalog?.threads ?? []).compactMap{merged.removeValue(forKey:$0.id)}+Array(merged.values)
            if chats != display{chats=display}
            let fullSidebar=cachedCatalog?.sidebar ?? state.sidebar
            if sidebar != fullSidebar{sidebar=fullSidebar}
            if bridgeCount != state.bridgeCount{bridgeCount=state.bridgeCount}
            if runtimeFix != state.runtimeFix{runtimeFix=state.runtimeFix}
            if contextCeilingPending != (state.contextCeilingPending ?? false){contextCeilingPending=state.contextCeilingPending ?? false}
            if compactionCompensation != state.compactionCompensation{compactionCompensation=state.compactionCompensation}
            if contextExtension != state.contextExtension{contextExtension=state.contextExtension}
            if contextReminders != state.contextReminders{contextReminders=state.contextReminders}
            if state.contextReminders?.hasOperationNotifications==true {
                if let data=try? await api(ControlAPI.contextReminders,body:["action":"take-operation-notifications"]),
                   let result=try? JSONDecoder().decode(ContextDevelopmentNotifications.self,from:data) {
                    for event in result.events{if let message=event.message{quotaResetNotifier.post(title:L("上下文管理开发通知"),body:message)}}
                }
            }
            if newChatDefaultsLimits != state.newChatDefaultsLimits{newChatDefaultsLimits=state.newChatDefaultsLimits}
            if newChatDefaults != state.newChatDefaults{newChatDefaults=state.newChatDefaults}
            if newChatDefaultsPending != (state.newChatDefaultsPending ?? false){newChatDefaultsPending=state.newChatDefaultsPending ?? false}
            if !serviceAvailable{serviceAvailable=true}
            if selectedID==nil{selectedID=chats.first?.id;fill()}
            else if waitingForModel,let metadata=selected?.modelMetadata,metadata.effective_context_window_percent != nil,metadata.max_context_window != nil{fill()}
            else if !budgetEdited,editingRevision != (selected?.policy?.revision ?? 0){fill()}
            if Localization.canonical(notice)=="正在读取本地状态…"||Localization.canonical(notice).hasPrefix("读取失败："){notice=bridgeCount>0 ? L("已接入 Codex。") : L("已加载本地聊天；打开聊天后实时同步。")}
        }catch{serviceAvailable=false;notice=L("读取失败：{0}", error.localizedDescription)}
    }
    func acceptQuota(_ value:QuotaState?){
        quota=value
        if value?.displayBuckets.contains(where:{$0.id==selectedQuotaID}) != true,let first=value?.displayBuckets.first{selectedQuotaID=first.id}
    }
    func resetCredits() async {
        guard let id=selectedQuota?.id else{return};quotaRefreshing=true;defer{quotaRefreshing=false}
        do{acceptQuota(try JSONDecoder().decode(QuotaState.self,from:await api(ControlAPI.quotaCreditBaseline,body:["id":id])));notice=L("Credits 基准已重置")}catch{notice=error.localizedDescription}
    }
    func refreshQuota() async {
        guard !quotaRefreshing else{return};quotaRefreshing=true;defer{quotaRefreshing=false}
        do{acceptQuota(try JSONDecoder().decode(QuotaState.self,from:await api(ControlAPI.quotaRefresh,body:[:])))}catch{notice=L("暂时无法读取额度")}
    }
    func updateApp(install:Bool=false) async {
        guard !checkingUpdates else{return}
        if install && updateState?.available != true{notice=L("已是最新版本");return}
        checkingUpdates=true;defer{checkingUpdates=false}
        if install {updateFailure=nil;preparingUpdate=true;showUpdatePanel()}
        do {
            let result=try JSONDecoder().decode(UpdateState.self,from:await api(install ? ControlAPI.installUpdate:ControlAPI.checkUpdate,body:[:])).forDesktop(appVersion)
            preparingUpdate=false
            if install {updateFailure=result.error}
            updateState=result
            if install && result.active {await refresh()}
            notice=result.error ?? (install ? L("正在更新…"):L(result.available ? "发现新版本":"已是最新版本"))
        } catch {
            if install {preparingUpdate=false;updateFailure=error.localizedDescription}
            notice=error.localizedDescription
        }
    }
    func scanChats() async {
        working=true;defer{working=false}
        do{_ = try await api(ControlAPI.scan,body:[:]);await refresh();notice=L("本地聊天已更新")}catch{notice=error.localizedDescription}
    }
    func setCompensation(_ enabled:Bool) async {
        changingCompensation=true;defer{changingCompensation=false}
        do{compactionCompensation=try JSONDecoder().decode(CompensationState.self,from:await api(ControlAPI.compensation,body:["enabled":enabled]));await refresh();notice=compactionCompensation?.message ?? ""}catch{notice=error.localizedDescription}
    }
    func setContextExtension(_ enabled:Bool) async {
        changingContextExtension=true;defer{changingContextExtension=false}
        do{let data=try await api(ControlAPI.contextExtension,body:["enabled":enabled]);contextExtension=try JSONDecoder().decode(ContextExtensionState.self,from:data);await refresh();fill();notice=contextExtension?.message ?? L("拓展设置已保存")}catch{notice=error.localizedDescription}
    }
    func setContextReminders(_ enabled:Bool) async {
        changingContextReminders=true;defer{changingContextReminders=false}
        do{contextReminders=try JSONDecoder().decode(ContextRemindersState.self,from:await api(ControlAPI.contextReminders,body:["enabled":enabled]));await refresh();notice=L(contextReminders?.message ?? "上下文提醒已关闭")}catch{notice=error.localizedDescription}
    }
    func contextLog(chatID:String) async throws -> [ContextDevelopmentNotifications.Event] {
        let data=try await api(ControlAPI.contextReminders,body:["action":"log","id":chatID])
        return try JSONDecoder().decode(ContextDevelopmentNotifications.self,from:data).events
    }
    func setContextOperationNotifications(_ enabled:Bool) async {
        changingContextReminders=true;defer{changingContextReminders=false}
        do{let data=try await api(ControlAPI.contextReminders,body:["action":"set-operation-notifications","enabled":enabled]);contextReminders=try JSONDecoder().decode(ContextRemindersState.self,from:data)}catch{notice=error.localizedDescription}
    }
    func setAllContextReminders(_ enabled:Bool) async {
        changingContextReminders=true;defer{changingContextReminders=false}
        do{let data=try await api(ControlAPI.contextReminders,body:["action":"set-all-chats","enabled":enabled]);contextReminders=try JSONDecoder().decode(ContextRemindersState.self,from:data)}catch{notice=error.localizedDescription}
    }
    func setChatContextReminders(_ id:String,enabled:Bool) async {
        guard !changingChatContextReminders else{return}
        changingChatContextReminders=true;defer{changingChatContextReminders=false}
        do{let data=try await api(ControlAPI.contextReminders,body:["action":"set-chat","id":id,"enabled":enabled]);contextReminders=try JSONDecoder().decode(ContextRemindersState.self,from:data)}catch{notice=error.localizedDescription}
    }
    func saveContextReminderConfig(_ config:ContextReminderConfig,revision:Int) async -> Bool {
        do{let object=try JSONSerialization.jsonObject(with:JSONEncoder().encode(config));let data=try await api(ControlAPI.contextReminders,body:["action":"configure","config":object,"expectedRevision":revision]);contextReminders=try JSONDecoder().decode(ContextRemindersState.self,from:data);notice=L("实验参数已保存");return true}catch{notice=error.localizedDescription;return false}
    }
    func previewContextReminderConfig(_ config:ContextReminderConfig) async throws -> String {
        let object=try JSONSerialization.jsonObject(with:JSONEncoder().encode(config));var body:[String:Any]=["action":"preview","config":object];if let id=selected?.id{body["id"]=id}
        return try JSONDecoder().decode(ContextReminderPreview.self,from:await api(ControlAPI.contextReminders,body:body)).text
    }
    func defaultContextReminderConfig() async throws -> ContextReminderConfig {
        try JSONDecoder().decode(ContextReminderDefaults.self,from:await api(ControlAPI.contextReminders,body:["action":"defaults"])).config
    }
    func fill(){
        defer{budgetEdited=false}
        guard let chat=selected else{return};editingRevision=chat.policy?.revision ?? 0;pendingMetadataID=nil
        reserve=String(chat.policy?.reserve ?? 16000);floor=String(chat.policy?.retainedFloor ?? 0)
        guard let percent=chat.modelMetadata?.effective_context_window_percent,(1...100).contains(percent),chat.modelMetadata?.max_context_window != nil else{pendingMetadataID=chat.id;return}
        if let policy=chat.policy{
            let usable=policy.window*percent/100
            let actualCompact=min(policy.compact,policy.window*90/100)
            windowK=Double(max(2,min(usable/1000,maximumWindowK)))
            compactK=Double(max(1,min(actualCompact/1000,maximumCompactK)))
            ratioNumerator=Int(compactK);ratioDenominator=Int(windowK)
        }else if chat.modelMetadata?.context_ceiling != nil {setWindowK(Double((chat.observedWindow ?? 920000)/1000));setCompactK(Double(maximumCompactK))}
        else{ratioNumerator=90;ratioDenominator=100;setWindowK(400)}
    }
    func calculate() throws -> BudgetPreview {
        guard selected?.ambiguous != true else{throw BudgetInputError(message:L("检测到多个接入进程，请完整重启 Codex"))}
        guard let metadata=selected?.modelMetadata,let percent=metadata.effective_context_window_percent,let maximum=metadata.max_context_window else{throw BudgetInputError(message:L("等待当前模型信息后即可设置实际可用窗口"))}
        guard metadata.context_catalog_ready != false else{throw BudgetInputError(message:bridgeCount==0 ? L("打开 Codex 并进入聊天后即可调整"):selected?.connected == true ? L("请完整退出并重开 Codex，使上下文设置生效"):L("请先在 Codex 打开此聊天"))}
        guard !waitingForModel else{throw BudgetInputError(message:L("正在读取此聊天的窗口设置"))}
        guard Int(compactK)<=maximumCompactK else{throw BudgetInputError(message:L("压缩阈值需保留下一轮输入余量"))}
        return try BudgetMath.sliderPreview(windowK:Int(windowK),compactK:Int(compactK),effectivePercent:percent,maximumRawWindow:maximum)
    }
    var preview:BudgetPreview? {try? calculate()}
    var previewError:String? {do{_ = try calculate();return nil}catch{return error.localizedDescription}}
    var maximumUsableWindow:Int? {guard let m=selected?.modelMetadata,let p=m.effective_context_window_percent,let w=m.max_context_window else{return nil};return w*p/100}
    var maximumWindowK:Int {max(2,(maximumUsableWindow ?? 400000)/1000)}
    var maximumCompactK:Int {
        guard let m=selected?.modelMetadata,let p=m.effective_context_window_percent,let w=m.max_context_window else{return 1}
        let native=(try? BudgetMath.maximumSliderCompactK(windowK:Int(windowK),effectivePercent:p,maximumRawWindow:w)) ?? 1
        let safe=m.context_ceiling.map{max(1000,$0-max(16000,(try? BudgetMath.tokens(reserve)) ?? 16000))/1000} ?? Int.max
        return min(native,safe)
    }
    var canEditBudget:Bool {!waitingForModel && (maximumUsableWindow ?? 0)>=2000 && selected?.modelMetadata?.context_catalog_ready != false}
    var compactPercent:Double {compactK/windowK*100}
    func setWindowK(_ value:Double){
        budgetEdited=true
        windowK=max(2,min(Double(maximumWindowK),value.rounded()))
        compactK=Double(BudgetMath.linkedSliderCompactK(windowK:Int(windowK),ratioNumerator:ratioNumerator,ratioDenominator:ratioDenominator,maximumK:maximumCompactK))
    }
    func setCompactK(_ value:Double){
        budgetEdited=true
        compactK=max(1,min(Double(maximumCompactK),value.rounded()))
        ratioNumerator=Int(compactK);ratioDenominator=Int(windowK)
    }
    func setRatio(_ value:Int){ratioNumerator=value;ratioDenominator=100;setWindowK(windowK)}
    var policy:[String:Any] {get throws {let budget=try calculate();return ["window":budget.rawWindow,"compact":budget.compact,"reserve":reserve,"retainedFloor":floor,"scope":"total"]}}
    func policyCommand(_ raw:[String:Any],usableWindow:Int)->[String:Any]{
        if !supportsVisibleBudget{return ["policy":raw]}
        var budget=raw;budget.removeValue(forKey:"window");budget["usableWindow"]=usableWindow
        return ["budget":budget]
    }
    func act(_ action:String) async {
        guard let chat=selected else{return};working=true;defer{working=false}
        do {
            var body:[String:Any]=["id":chat.id]
            if action=="preflight"||action=="policy"{body.merge(policyCommand(try policy,usableWindow:Int(windowK)*1000),uniquingKeysWith:{$1})}
            if action=="policy"{body["apply"]=true;body["expectedRevision"]=editingRevision}
            let data=try await api(ControlAPI.routes[action] ?? "/invalid",body:body)
            let object=try JSONSerialization.jsonObject(with:data) as? [String:Any]
            if action=="preflight"{notice=(object?["message"] as? String ?? L("预检完成"))+((object?["notes"] as? [String])?.map{"\n"+$0}.joined() ?? "")}
            else if action=="policy"{editingRevision=(object?["policy"] as? [String:Any])?["revision"] as? Int ?? editingRevision;budgetEdited=false;notice=""}
            else{notice=object?["message"] as? String ?? L("操作已提交。")}
            await refresh()
        }catch{notice=error.localizedDescription}
    }
    func setRuntimeFix(_ enabled:Bool) async {
        if changingRuntimeFix{return};changingRuntimeFix=true;defer{changingRuntimeFix=false}
        do {
            runtimeFix=try JSONDecoder().decode(RuntimeFixState.self,from:await api(ControlAPI.runtimeFix,body:["enabled":enabled]))
            notice=runtimeFix?.message ?? L("设置已保存")
        }catch{notice=error.localizedDescription}
    }
    func launchCodex(){
        do {
            let settings=try JSONDecoder().decode(DesktopSettings.self,from:Data(contentsOf:home.appendingPathComponent("settings.json")))
            let app=URL(fileURLWithPath:settings.desktopExecutable).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            let process=Process();process.executableURL=URL(fileURLWithPath:"/usr/bin/open");process.arguments=["-a",app.path]
            try process.run();notice=L("已请求打开 Codex；预算控制会随运行时自动接入。")
        }catch{notice=error.localizedDescription}
    }
}

func formatted(_ n:Int?) -> String {guard let n else{return L("待观测")};return n.formatted()+" tokens"}
func phaseName(_ value:String?, connected:Bool = false) -> String {
    switch value {case "connection_conflict":return L("接入进程冲突");case "extension_pending":return L("等待重开 Codex");case "compacting":return L("正在保护性压缩");case "confirmed":return L("窗口已确认");case "awaiting_runtime_confirmation":return L("预算已加载 · 待确认");case "reloading":return L("正在应用");case "waiting_for_idle","queued":return L("等待轮次结束");case "needs_compaction":return L("需要先压缩");case "needs_observation":return L("等待用量记录");case "metadata_missing":return L("等待模型目录");case "error","mismatch":return L("需要处理");case "saved":return L("已保存");default:return L(connected ? "已接入":"尚未接入")}
}

enum PanelStyle {
    static let background=Color(white:0.095)
    static let surface=Color(white:0.16)
    static let border=Color.white.opacity(0.09)
    static let blue=Color(red:0.27,green:0.50,blue:0.99)
    static let headroom=Color(white:0.55)
}

private struct QuietButtonStyle:ButtonStyle {
    var selected=false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration:Configuration)->some View {
        configuration.label.font(.system(size:12,weight:.medium))
            .padding(.horizontal,12).padding(.vertical,7)
            .foregroundStyle(selected ? PanelStyle.blue:Color.secondary)
            .background(selected ? PanelStyle.blue.opacity(0.13):Color.white.opacity(configuration.isPressed ? 0.10:0.04),in:Capsule())
            .overlay(Capsule().strokeBorder(selected ? PanelStyle.blue.opacity(0.25):Color.clear,lineWidth:1))
            .scaleEffect(configuration.isPressed ? 0.97:1)
            .opacity(enabled ? 1:0.35)
    }
}

private struct ApplyButtonStyle:ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration:Configuration)->some View {
        configuration.label.font(.system(size:12,weight:.medium)).padding(.horizontal,16).padding(.vertical,9)
            .foregroundStyle(.white).background(PanelStyle.blue.opacity(enabled ? (configuration.isPressed ? 0.8:1):0.35),in:Capsule())
    }
}

enum BudgetThumb {case compact,window}

/// Integrate motion locally so changing the budget changes speed without
/// teleporting particles. Additional short streams make the right side denser.
@MainActor private final class BudgetParticleClock {
    private var anchor=Date.timeIntervalSinceReferenceDate
    private var offset=0.0
    private var speed=0.055
    private var paused=false
    func phase(at time:Double)->Double {offset+(paused ? 0:max(0,time-anchor)*speed)}
    func update(intensity:Double,paused:Bool){
        let now=Date.timeIntervalSinceReferenceDate
        offset=phase(at:now);anchor=now
        speed=0.055+0.18*max(0,min(1,intensity));self.paused=paused
    }
}

@MainActor private struct BudgetFlowParticles:View {
    let intensity:Double
    let paused:Bool
    let reducedMotion:Bool
    @State private var clock=BudgetParticleClock()
    var body:some View {
        TimelineView(.animation(minimumInterval:1.0/30,paused:paused || reducedMotion)){timeline in
            let phase=clock.phase(at:timeline.date.timeIntervalSinceReferenceDate)
        Canvas {context,size in
                guard !reducedMotion else{return}
                let level=max(0,min(1,intensity))
                let population=max(2,min(40,size.width/38*(0.55+1.5*level)))
                for index in 0..<40 {
                    let visibility=max(0,min(1,population-Double(index)))
                    guard visibility>0 else{continue}
                    let seed=(Double(index)*0.61803398875).truncatingRemainder(dividingBy:1)
                    let start=[0.0,0.25,0.50,0.70][index%4]
                    let progress=(phase*(0.85+seed*0.3)/(1-start)+seed).truncatingRemainder(dividingBy:1)
                    let accelerated=(exp(progress*1.25)-1)/(exp(1.25)-1)
                    let x=(start+(1-start)*accelerated)*size.width
                    let lane=(Double((index*7)%13)/12-0.5)*size.height*0.58
                    let y=size.height/2+lane+sin(progress*Double.pi*2+seed*6)*1.5
                    let diameter=1.4+seed*1.6
                    let fade=pow(max(0,sin(progress*Double.pi)),0.65)
                    let opacity=visibility*fade*(0.24+0.32*level)
                    context.fill(Path(ellipseIn:CGRect(x:x-diameter/2,y:y-diameter/2,width:diameter,height:diameter)),with:.color(.white.opacity(opacity)))
                }
            }
        }
        .onChange(of:intensity,initial:true){_,value in clock.update(intensity:value,paused:paused || reducedMotion)}
        .onChange(of:paused){_,value in clock.update(intensity:intensity,paused:value || reducedMotion)}
        .onChange(of:reducedMotion){_,value in clock.update(intensity:intensity,paused:paused || value)}
        .allowsHitTesting(false)
    }
}


/// Both handles share the model-capacity scale. The selected handle stays fixed
/// during a gesture even when moving the window also moves the linked threshold.
@MainActor struct BudgetRangeSlider:View {
    @Binding var window:Double
    @Binding var compact:Double
    @Binding var selection:BudgetThumb
    let maximumWindow:Int
    let maximumCompact:Int
    var compactStyle=false
    var windowOnly=false
    var onEditingChanged:(Bool)->Void={_ in}
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isEnabled) private var enabled
    @FocusState private var focused:Bool
    @State private var active=NSApplication.shared.isActive
    @State private var dragging:BudgetThumb?
    @State private var grabOffset:CGFloat=0
    @State private var dragUpdates=MenuDragUpdates()
    private var diameter:CGFloat {compactStyle ? 22:32}
    private var trackHeight:CGFloat {compactStyle ? 16:26}
    var body:some View {
        GeometryReader {geometry in
            let travel=max(1,geometry.size.width-diameter)
            let windowX=diameter/2+travel*max(0,min(1,window/Double(max(1,maximumWindow))))
            let compactX=diameter/2+travel*max(0,min(1,compact/Double(max(1,maximumWindow))))
            let fillX=windowOnly ? windowX:compactX
            ZStack(alignment:.leading){
                ZStack(alignment:.leading){
                    Rectangle().fill(.white.opacity(0.10))
                    if maximumWindow==920 && Int(window)==920 {MaxContextFlow(vivid:true,paused:(!compactStyle && !active) || !enabled).frame(width:fillX)}else{Rectangle().fill(PanelStyle.blue).frame(width:fillX)}
                    if !windowOnly{Rectangle().fill(PanelStyle.headroom.opacity(0.8)).frame(width:max(0,windowX-compactX)).offset(x:compactX)}
                    HStack {ForEach(0..<5){_ in Circle().fill(.white.opacity(0.18)).frame(width:3,height:3).frame(maxWidth:.infinity)}}.padding(.horizontal,diameter/2)
                    if !(maximumWindow==920 && Int(window)==920) {BudgetFlowParticles(intensity:(windowOnly ? window:compact)/Double(max(1,maximumWindow)),paused:reduceMotion || (!compactStyle && !active) || !enabled,reducedMotion:reduceMotion)
                        .frame(width:fillX).clipped()}
                }.frame(height:trackHeight).clipShape(Capsule())
                    .overlay(Capsule().strokeBorder(LinearGradient(colors:[.white.opacity(0.17),.white.opacity(0.035)],startPoint:.top,endPoint:.bottom),lineWidth:1).frame(height:trackHeight))
                if !windowOnly{thumb(.compact).offset(x:compactX-diameter/2).zIndex(selection == .compact ? 2:1)}
                thumb(.window).offset(x:windowX-diameter/2).zIndex(selection == .window ? 2:1)
            }
            .frame(height:compactStyle ? 24:34).frame(maxHeight:.infinity).contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance:0).onChanged {event in
                guard enabled else{return}
                if dragging==nil {
                    dragUpdates.reset();onEditingChanged(true)
                    // In tight ranges, choosing the numeric heading first also
                    // lets the user select a handle whose hit areas overlap.
                    let left=abs(event.startLocation.x-compactX),right=abs(event.startLocation.x-windowX)
                    if windowOnly{dragging = .window}
                    else if abs(compactX-windowX)<diameter {
                        dragging=event.startLocation.x<(compactX+windowX)/2 ? .compact:.window
                    }else{dragging=abs(left-right)<3 ? selection:(left<right ? .compact:.window)}
                    let center=dragging == .compact ? compactX:windowX
                    grabOffset=abs(event.startLocation.x-center)<=diameter/2 ? event.startLocation.x-center:0
                    selection=dragging!;focused=true
                }
                let tokens=(max(0,min(1,(event.location.x-grabOffset-diameter/2)/travel))*Double(maximumWindow)).rounded()
                let target=dragging ?? selection
                if compactStyle{dragUpdates.submit{setDragValue(tokens,target:target)}}
                else{setDragValue(tokens,target:target)}
            }.onEnded {event in
                let tokens=(max(0,min(1,(event.location.x-grabOffset-diameter/2)/travel))*Double(maximumWindow)).rounded()
                dragUpdates.finish{setDragValue(tokens,target:dragging ?? selection)}
                dragging=nil;onEditingChanged(false)
            })
            .animation(reduceMotion || dragging != nil ? nil:.easeOut(duration:0.18),value:window)
            .animation(reduceMotion || dragging != nil ? nil:.easeOut(duration:0.18),value:compact)
        }
        .frame(height:compactStyle ? 28:46).opacity(enabled ? 1:0.4)
        .focusable(enabled).focusEffectDisabled().focused($focused)
        .onKeyPress(.leftArrow){guard enabled else{return .ignored};adjust(-1);return .handled}
        .onKeyPress(.rightArrow){guard enabled else{return .ignored};adjust(1);return .handled}
        .onChange(of:selection){_,_ in if enabled{focused=true}}
        .accessibilityRepresentation {
            HStack {
                if !windowOnly{Slider(value:$compact,in:1...Double(max(2,maximumCompact)),step:1).accessibilityLabel(L("压缩触发点")).accessibilityValue("\(Int(compact))K").disabled(!enabled || maximumCompact<=1)}
                Slider(value:$window,in:2...Double(max(3,maximumWindow)),step:1).accessibilityLabel(L("上下文窗口上限")).accessibilityValue("\(Int(window))K").disabled(!enabled || maximumWindow<=2)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for:NSApplication.didBecomeActiveNotification)){_ in active=true}
        .onReceive(NotificationCenter.default.publisher(for:NSApplication.didResignActiveNotification)){_ in active=false}
        .onAppear{active=NSApplication.shared.isActive}.onDisappear{active=false;dragUpdates.cancel()}
    }
    private func setDragValue(_ value:Double,target:BudgetThumb){
        if !windowOnly && target == .compact{compact=max(1,min(Double(maximumCompact),value))}
        else{window=max(2,min(Double(maximumWindow),value))}
    }
    private func thumb(_ target:BudgetThumb)->some View {
        Circle().fill(LinearGradient(colors:target == .compact ? (maximumWindow==920 && Int(window)==920 ? [Color(red:0.78,green:0.59,blue:1),.purple]:[Color(red:0.43,green:0.63,blue:1),PanelStyle.blue]):[.white,Color(white:0.93)],startPoint:.topLeading,endPoint:.bottomTrailing))
            .overlay(Circle().strokeBorder(LinearGradient(colors:[.white.opacity(0.95),.white.opacity(0.35),.black.opacity(0.18)],startPoint:.topLeading,endPoint:.bottomTrailing),lineWidth:1))
            .overlay(Circle().strokeBorder(.white.opacity(target == .compact ? 0.35:0.65),lineWidth:0.75).padding(2))
            .frame(width:diameter,height:diameter)
            .shadow(color:.black.opacity(dragging==target ? 0.30:0.20),radius:dragging==target ? 6:4,y:2)
            .scaleEffect(dragging==target ? 1.07:1)
    }
    private func adjust(_ delta:Double){
        if !windowOnly && selection == .compact{compact=max(1,min(Double(maximumCompact),compact+delta))}
        else{window=max(2,min(Double(maximumWindow),window+delta))}
    }
}

struct RuntimeFixControl:View {
    @ObservedObject var model:Controller
    var body:some View {
                if let fix=model.runtimeFix {
                    VStack(alignment:.leading,spacing:7){
                        Toggle(L("提前压缩修复"),isOn:Binding(get:{model.runtimeFix?.enabled ?? false},set:{value in Task{await model.setRuntimeFix(value)}}))
                            .toggleStyle(.switch).controlSize(.small)
                            .disabled(model.changingRuntimeFix || (!fix.enabled && (!fix.available || !fix.compatible)))
                        Text(L(fix.message)).font(.caption2).foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true)
                        DisclosureGroup(L("修复说明")){
                            VStack(alignment:.leading,spacing:6){
                                Text(L("避免历史推理重复计数。使用独立修复版 Codex {0}，切换后需完全退出并重开 Codex。", fix.baseVersion))
                                Text(L("社区修复 · 适用于跨轮推理；以服务器已计入历史推理为前提。"))
                                Link(L("查看补丁"),destination:URL(string:"https://github.com/coinman-dev/codex-context-accounting-fix")!)
                            }.font(.caption2).foregroundStyle(.secondary).padding(.top,5)
                        }.font(.caption2).foregroundStyle(.secondary)
                    }.padding(10).background(.white.opacity(0.04),in:RoundedRectangle(cornerRadius:10))
                }
    }
}

private struct ProjectFolderIcon:Shape {
    let expanded:Bool
    func path(in rect:CGRect)->Path {
        var p=Path()
        p.move(to:CGPoint(x:3,y:expanded ? 17:8));p.addLine(to:CGPoint(x:3,y:5))
        p.addQuadCurve(to:CGPoint(x:5,y:3),control:CGPoint(x:3,y:3))
        p.addLine(to:CGPoint(x:9,y:3));p.addLine(to:CGPoint(x:12,y:6));p.addLine(to:CGPoint(x:19,y:6))
        p.addQuadCurve(to:CGPoint(x:21,y:8),control:CGPoint(x:21,y:6))
        if expanded {
            p.addLine(to:CGPoint(x:21,y:10))
            p.move(to:CGPoint(x:3,y:17));p.addLine(to:CGPoint(x:6.5,y:10));p.addLine(to:CGPoint(x:22,y:10));p.addLine(to:CGPoint(x:18,y:19))
            p.addQuadCurve(to:CGPoint(x:16.2,y:20),control:CGPoint(x:17.5,y:20))
        }else{
            p.addLine(to:CGPoint(x:21,y:18));p.addQuadCurve(to:CGPoint(x:19,y:20),control:CGPoint(x:21,y:20))
        }
        p.addLine(to:CGPoint(x:5,y:20));p.addQuadCurve(to:CGPoint(x:3,y:18),control:CGPoint(x:3,y:20));p.closeSubpath()
        if !expanded {p.move(to:CGPoint(x:3,y:8));p.addLine(to:CGPoint(x:21,y:8))}
        return p.applying(CGAffineTransform(scaleX:rect.width/24,y:rect.height/24).concatenating(CGAffineTransform(translationX:rect.minX,y:rect.minY)))
    }
}

private struct SidebarClockIcon:Shape {
    func path(in rect:CGRect)->Path {
        var p=Path(ellipseIn:CGRect(x:3,y:3,width:18,height:18))
        p.move(to:CGPoint(x:12,y:7));p.addLine(to:CGPoint(x:12,y:12));p.addLine(to:CGPoint(x:15,y:14))
        return p.applying(CGAffineTransform(scaleX:rect.width/24,y:rect.height/24).concatenating(CGAffineTransform(translationX:rect.minX,y:rect.minY)))
    }
}

struct ProjectChatSidebar:View {
    @ObservedObject var model:Controller
    @AppStorage("project-sidebar-expanded") private var expandedJSON="[]"
    @State private var hoveredProject:String?
    @AppStorage("projects-section-expanded") private var projectsExpanded=true
    @AppStorage("recent-sidebar-expanded") private var recentExpanded=true
    @State private var recentHovered=false
    private var expanded:Set<String> {Set((try? JSONDecoder().decode([String].self,from:Data(expandedJSON.utf8))) ?? [])}
    private var projects:[SidebarProject] {model.sidebar?.projects ?? []}
    private var recent:[Chat] {model.chats.sorted{($0.lastActivityAt ?? 0)>($1.lastActivityAt ?? 0)}}
    private func setExpanded(_ id:String,_ value:Bool){
        var ids=expanded;if value{ids.insert(id)}else{ids.remove(id)}
        if let data=try? JSONEncoder().encode(ids.sorted()),let json=String(data:data,encoding:.utf8){expandedJSON=json}
    }
    var body:some View {
        ScrollView {
            LazyVStack(alignment:.leading,spacing:8){
                projectList
                VStack(alignment:.leading,spacing:4){
                    Button{recentExpanded.toggle()}label:{
                        HStack(spacing:7){
                            Text(L("最近")).font(.system(size:12,weight:.medium))
                            Spacer(minLength:2)
                            Text("\(recent.count)").font(.caption).foregroundStyle(.secondary)
                            Image(systemName:recentExpanded ? "chevron.down":"chevron.right").font(.system(size:10)).frame(width:12,height:12)
                        }.padding(.horizontal,10).padding(.vertical,6).frame(maxWidth:.infinity,alignment:.leading)
                            .background(Color.white.opacity(recentHovered ? 0.065:0),in:RoundedRectangle(cornerRadius:8))
                            .overlay(RoundedRectangle(cornerRadius:8).stroke(Color.white.opacity(recentHovered ? 0.1:0),lineWidth:1))
                            .contentShape(Rectangle())
                    }.buttonStyle(.plain).accessibilityValue(L(recentExpanded ? "已展开":"已折叠")).onHover{recentHovered=$0}
                    if recentExpanded {
                        LazyVStack(spacing:4){
                            if recent.isEmpty{empty("暂无最近聊天")}
                            ForEach(recent){chat in chatRow(chat)}
                        }
                    }
                }
            }.frame(maxWidth:.infinity,alignment:.leading).padding(.bottom,4)
                .background(SidebarScrollStyle().frame(width:0,height:0))
                .softScrollEdges(28)
        }
    }
    private var projectList:some View {
        let byID=Dictionary(model.chats.map{($0.id,$0)},uniquingKeysWith:{first,_ in first})
        return LazyVStack(alignment:.leading,spacing:3){
            Button{projectsExpanded.toggle()}label:{
                HStack(spacing:7){Text(L("项目")).font(.system(size:12,weight:.medium));Spacer();Text("\(projects.count)").font(.caption);Image(systemName:projectsExpanded ? "chevron.down":"chevron.right").font(.system(size:10)).frame(width:12,height:12)}.foregroundStyle(.secondary).padding(.horizontal,10).padding(.vertical,6).frame(maxWidth:.infinity,alignment:.leading).contentShape(Rectangle())
            }.buttonStyle(.plain).accessibilityValue(L(projectsExpanded ? "已展开":"已折叠"))
            if projectsExpanded{
                if projects.isEmpty{empty("暂无本地项目")}
                ForEach(projects){project in
                    let open=expanded.contains(project.id)
                    VStack(alignment:.leading,spacing:2){
                        Button{setExpanded(project.id,!open)}label:{
                            HStack(spacing:7){
                                ProjectFolderIcon(expanded:open).stroke(style:StrokeStyle(lineWidth:1,lineCap:.round,lineJoin:.round)).foregroundStyle(.white.opacity(0.85)).frame(width:17,height:17)
                                Text(project.name).font(.system(size:12,weight:.medium)).lineLimit(1).truncationMode(.middle)
                                Spacer(minLength:2)
                                Text("\(project.threadIds.count)").font(.caption).foregroundStyle(.secondary)
                            }.padding(.horizontal,10).padding(.vertical,6).frame(maxWidth:.infinity,alignment:.leading)
                                .background(Color.white.opacity(hoveredProject==project.id ? 0.065:0),in:RoundedRectangle(cornerRadius:8))
                                .overlay(RoundedRectangle(cornerRadius:8).stroke(Color.white.opacity(hoveredProject==project.id ? 0.1:0),lineWidth:1))
                                .contentShape(Rectangle())
                        }.buttonStyle(.plain).help(project.roots.joined(separator:"\n"))
                            .accessibilityLabel(project.name).accessibilityValue(L(open ? "已展开":"已折叠"))
                            .onHover{inside in if inside{hoveredProject=project.id}else if hoveredProject==project.id{hoveredProject=nil}}
                        if open {
                            LazyVStack(spacing:4){
                                if project.threadIds.isEmpty{empty("暂无聊天")}
                                ForEach(project.threadIds.compactMap{byID[$0]}){chat in chatRow(chat)}
                            }.padding(.leading,14)
                        }
                    }
                }
            }
        }
    }
    private func heading(_ title:String,count:Int)->some View {
        HStack{Text(L(title));Spacer();Text("\(count)")}.font(.system(size:11,weight:.medium)).foregroundStyle(.secondary).padding(.horizontal,10)
    }
    private func empty(_ title:String)->some View {
        Text(L(title)).font(.caption).foregroundStyle(.secondary).padding(10).frame(maxWidth:.infinity,alignment:.leading)
    }
    private func chatRow(_ chat:Chat)->some View {
        Button{model.selectedID=chat.id}label:{
            VStack(alignment:.leading,spacing:3){
                Text(chat.title).font(.system(size:12,weight:.medium)).lineLimit(1).truncationMode(.middle)
                HStack(spacing:10){
                    Text(model.sidebar?.projects.first(where:{$0.threadIds.contains(chat.id)})?.name ?? L("单独聊天")).lineLimit(1).truncationMode(.tail)
                    Spacer(minLength:0)
                    Text(L(chat.connected ? "已接入":"未接入")).fixedSize()
                }.font(.system(size:10)).foregroundStyle(.secondary)
            }.frame(maxWidth:.infinity,alignment:.leading).padding(.horizontal,10).padding(.vertical,8)
                .background(model.selectedID==chat.id ? Color.white.opacity(0.08):Color.white.opacity(0.015),in:RoundedRectangle(cornerRadius:12)).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityAddTraits(model.selectedID==chat.id ? .isSelected:[])
    }
}

@MainActor private struct ContextManagementLogView:View {
    let model:Controller
    let chat:Chat
    @Environment(\.dismiss) private var dismiss
    @State private var events:[ContextDevelopmentNotifications.Event]=[]
    @State private var loading=true
    @State private var error:String?
    var body:some View {
        VStack(alignment:.leading,spacing:12){
            HStack{
                Text(L("上下文管理日志")).font(.title2)
                Spacer()
                Button(L("关闭")){dismiss()}.keyboardShortcut(.cancelAction)
            }
            HStack{
                Text(chat.title).foregroundStyle(.secondary)
                Spacer()
                Button(L("刷新")){Task{await load()}}.disabled(loading)
            }
            if loading{ProgressView().frame(maxWidth:.infinity,maxHeight:.infinity)}
            else if let error{Text(error).foregroundStyle(.orange).frame(maxHeight:.infinity)}
            else if events.isEmpty{Text(L("此聊天暂无上下文管理日志")).foregroundStyle(.secondary).frame(maxHeight:.infinity)}
            else{
                ScrollView{
                    VStack(alignment:.leading,spacing:12){
                        ForEach(events,id:\.id){event in
                            Divider()
                            HStack{
                                Text(event.logTitle).fontWeight(.medium)
                                Spacer()
                                if let at=event.at{Text(Date(timeIntervalSince1970:at/1000).formatted()).font(.caption).foregroundStyle(.secondary)}
                            }
                            Text(event.logDetail).font(.caption).foregroundStyle(.secondary)
                            if let planner=event.planner{
                                DisclosureGroup(L("查看发送的提示词")){
                                    Text(planner+(event.plannerTruncated==true ? "…" : "")).font(.system(.caption,design:.monospaced)).textSelection(.enabled).padding(.top,4)
                                }
                            }
                        }
                    }
                }
            }
        }.padding(20).frame(width:540,height:420).task{await load()}
    }
    private func load() async{
        loading=true;defer{loading=false}
        do{events=try await model.contextLog(chatID:chat.id);error=nil}
        catch{self.error=error.localizedDescription}
    }
}

struct ContentView: View {
    @ObservedObject var model:Controller
    @State private var contextLogChat:Chat?
    @State private var showControlPanel=false
    @State private var controlTab="general"
    @State private var selectedThumb:BudgetThumb = .window
    var body: some View {
        // Keep content below the native title bar; NavigationSplitView installs
        // an automatic toolbar/sidebar chrome inside this AppKit-hosted window.
        Group {
            if let queueID=model.queueDetailID {
                TaskQueueDetailView(model:model,chatID:queueID,onBack:{model.queueDetailID=nil})
            } else if model.showQuotaAnalytics {
                QuotaAnalyticsView(model:model,onBack:{model.showQuotaAnalytics=false})
            } else {
        HSplitView {
            GeometryReader{geometry in
            VStack(alignment:.leading,spacing:14){
                HStack(spacing:7){
                    Circle().fill((model.serviceAvailable && model.bridgeCount>0) ? Color.green:Color.gray).frame(width:7,height:7)
                    Text("Codex").font(.system(size:11)).foregroundStyle(.secondary)
                    Spacer()
                    Text("v"+model.appVersion).font(.system(size:10)).foregroundStyle(.secondary)
                    if model.updateState?.available==true || ["downloading","installing"].contains(model.updateState?.phase ?? "") {
                        let updating=["downloading","installing"].contains(model.updateState?.phase ?? "")
                        Button{Task{await model.updateApp(install:true)}}label:{
                            HStack(spacing:4){Image(systemName:updating ? "arrow.triangle.2.circlepath":"arrow.down.circle");Text(L(updating ? "更新中":"有更新"))}.font(.system(size:10,weight:.medium)).padding(.horizontal,7).padding(.vertical,4)
                        }.buttonStyle(.plain).foregroundStyle(.green).background(Color.green.opacity(0.1),in:RoundedRectangle(cornerRadius:7)).disabled(updating || model.checkingUpdates)
                        .help(model.updateState?.error ?? L("安装更新 {0}",model.updateState?.version ?? "")).accessibilityIdentifier("quick-update-button")
                    }
                    Button{controlTab="general";showControlPanel=true}label:{Image(systemName:"gearshape").font(.system(size:17))}.buttonStyle(.plain).help(L("设置")).accessibilityIdentifier("control-panel-button")
                }
                .frame(maxWidth:.infinity,alignment:.leading)
                .accessibilityElement(children:.contain)
                .accessibilityLabel((model.serviceAvailable && model.bridgeCount>0) ? L("已连接 Codex"):L("等待 Codex 连接"))
                .help((model.serviceAvailable && model.bridgeCount>0) ? L("已连接 Codex"):L("等待 Codex 连接"))
                ProjectChatSidebar(model:model).frame(maxHeight:.infinity).padding(.trailing,-14)

                QuotaSidebarView(model:model,availableHeight:geometry.size.height,open:{controlTab="quota";showControlPanel=true})
            }.padding()
            }.frame(minWidth:310,idealWidth:340,maxWidth:380).background(PanelStyle.background)
            Group {
            ScrollView {
                VStack(alignment:.leading,spacing:24){
                    if let chat=model.selected {
                        VStack(alignment:.leading,spacing:7){Text(chat.title).font(.system(size:20,weight:.medium)).lineLimit(2).truncationMode(.tail);Text(chat.model.map{modelDisplayName($0)} ?? L("模型将在接入后识别")).font(.callout).foregroundStyle(.secondary)}
                        budgetEditor().disabled(!model.canEditBudget)
                        HStack(alignment:.center,spacing:16){
                            VStack(alignment:.leading,spacing:4){
                                Text(chat.observedWindowTitle+" · "+formatted(chat.displayedContextWindow)).font(.callout).foregroundStyle(.secondary)
                                Text(phaseName(chat.phase, connected:chat.connected)).font(.caption).foregroundStyle(.secondary).help(L(chat.message ?? ""))
                            }
                            Spacer()
                            Button(L("手动压缩")){Task{await model.act("compact")}}.buttonStyle(.bordered).disabled(!chat.canCompact || model.working).help(L("仅在聊天空闲时请求原生压缩"))
                            Button(L("应用")){Task{await model.act("policy")}}.buttonStyle(ApplyButtonStyle()).disabled(model.preview==nil || model.working)
                        }
                        if let error=model.previewError{Label(error,systemImage:"exclamationmark.circle").font(.callout).foregroundStyle(.orange)}
                        if !model.notice.isEmpty{Text(L(model.notice)).font(.caption).textSelection(.enabled).foregroundStyle(.secondary)}
                        let canManageContext = model.contextReminders?.enabled==true && chat.ephemeral != true && chat.canAcceptDirectInput != false
                        let trust = canManageContext && model.contextReminders?.manages(chat.id)==true ? model.contextReminders?.trust : nil
                        let canSkip = model.quotaReserve != nil && chat.ephemeral != true && chat.canAcceptDirectInput != false
                        if chat.compensation?.enabled==true || canManageContext || canSkip {
                            HStack {
                                if canSkip {
                                    Toggle(L("本聊天跳过 Chat 额度限制"),isOn:Binding(get:{model.quotaReserve?.skippedChats?.contains(chat.id)==true},set:{model.setReserve("skip-chat",$0,threadId:chat.id)}))
                                        .toggleStyle(.switch).controlSize(.small).disabled(model.quotaReserve?.login==nil || !model.serviceAvailable)
                                        .help(L("仅对当前账号的这条聊天生效，直到手动关闭"))
                                }
                                if let compensation=chat.compensation,compensation.enabled,let message=compensation.message{Text(L(message)).font(.caption).foregroundStyle(["limited","unavailable"].contains(compensation.status) ? Color.orange:Color.secondary).fixedSize(horizontal:false,vertical:true)}
                                Spacer()
                                if canManageContext {
                                    Toggle(L("自动管理上下文"),isOn:Binding(get:{model.contextReminders?.manages(chat.id)==true},set:{value in Task{await model.setChatContextReminders(chat.id,enabled:value)}}))
                                        .toggleStyle(.switch).fixedSize().disabled(!model.serviceAvailable || model.changingChatContextReminders)
                                        .tint(trust?.blocked == true ? Color.red : Color.accentColor)
                                        .accessibilityIdentifier("chat-context-reminders-toggle")
                                    Button(L("日志")){contextLogChat=chat}.buttonStyle(.bordered).disabled(!model.serviceAvailable)
                                        .accessibilityIdentifier("chat-context-log")
                                }
                            }
                        }
                        Divider()
                        if let trust=trust, trust.blocked || trust.state=="unknown" {
                            Text(L(trust.message)).font(.caption).foregroundStyle(trust.blocked ? Color.red : Color.secondary).fixedSize(horizontal:false,vertical:true)
                        }
                        TaskQueueStrip(model:model,chatID:chat.id)
                        ContextDetailsView(chatID:chat.id,title:chat.title,model:model).id(chat.id)
                    }else if model.initialStatePending{
                        ProgressView(L("正在读取本地状态…")).frame(maxWidth:.infinity)
                    }else if !model.serviceAvailable{
                        ContentUnavailableView(L("本地服务暂不可用"),systemImage:"exclamationmark.circle",description:Text(model.notice))
                    }else{
                        ContentUnavailableView(L("等待聊天接入"),systemImage:"bubble.left.and.bubble.right",description:Text(L("照常打开 Codex 并进入聊天，控制连接会随运行时自动启动。首次安装后请正常重开一次客户端。")))
                    }
                }.padding(32).frame(maxWidth:850,alignment:.leading).frame(maxWidth:.infinity).softScrollEdges()
            }
            }.frame(minWidth:650).background(PanelStyle.background)
        }
            }
        }
        .frame(minWidth:960,minHeight:670)
        .overlay(alignment:.bottomTrailing){
            if let first=model.missingModels.first {
                Button{Task{await model.confirmModelRefresh()}} label:{
                    Label(L("发现新模型")+" · "+first,systemImage:"arrow.clockwise").lineLimit(1)
                }.buttonStyle(.borderedProminent).clipShape(Capsule()).disabled(model.refreshingModels)
                    .help(model.missingModels.joined(separator:", ")).padding(20)
            }
        }
        .background(PanelStyle.background)
        .preferredColorScheme(.dark).tint(PanelStyle.blue).environment(\.locale,Localization.locale)
        .onChange(of:model.selectedID){_,_ in model.showQuotaAnalytics=false;model.fill();Task{await model.refresh()}}
        .overlay(alignment:.bottomTrailing){
            if model.quotaReserve != nil && !model.showQuotaAnalytics {ReserveToolbox(model:model).padding(20)}
        }
        .sheet(item:$contextLogChat){chat in ContextManagementLogView(model:model,chat:chat)}
        .sheet(isPresented:$showControlPanel){MainControlPanelView(model:model,initialTab:controlTab,close:{showControlPanel=false})}

    }
    private func budgetEditor()->some View {
        VStack(alignment:.leading,spacing:12){
            HStack {
                budgetValue(L("压缩触发"),value:model.compactK,color:PanelStyle.blue,thumb:.compact)
                Spacer()
                budgetValue(L("上下文窗口"),value:model.windowK,color:.white,thumb:.window)
                Button{model.fill()}label:{Image(systemName:"arrow.counterclockwise")}.buttonStyle(.plain).foregroundStyle(.secondary).help(L("重新载入已保存预算"))
            }
            BudgetRangeSlider(window:Binding(get:{model.windowK},set:{model.setWindowK($0)}),compact:Binding(get:{model.compactK},set:{model.setCompactK($0)}),selection:$selectedThumb,maximumWindow:model.maximumWindowK,maximumCompact:model.maximumCompactK)
            HStack{Text("0K");Spacer();Text(L("模型上限 {0}K",model.maximumWindowK))}.font(.caption2).foregroundStyle(.tertiary)
        }
    }
    private func budgetValue(_ title:String,value:Double,color:Color,thumb:BudgetThumb)->some View {
        Button{selectedThumb=thumb}label:{HStack(spacing:8){Text(title).foregroundStyle(.secondary);Text("\(Int(value))K").foregroundStyle(color).monospacedDigit()}.font(.callout)}.buttonStyle(.plain).accessibilityLabel(L("选择{0}滑块，{1}K",title,Int(value)))
    }
}

extension Controller {
    private struct CatalogNotice:Decodable {let missing:[String]}
    private struct RefreshResult:Decodable {let ids:[String]?;let count:Int?;let restart:String;let token:String?}

    private func firstNotice(_ key:String)->Bool {
        let defaults=UserDefaults.standard
        let seen=Set(defaults.stringArray(forKey:key) ?? [])
        guard !Set(missingModels).isSubset(of:seen) else{return false}
        defaults.set(Array(seen.union(missingModels)),forKey:key)
        return true
    }
    func observeModels(visible:Bool){
        guard serviceAvailable,!refreshingModels,!modelCheckRunning else{return}
        if Date()>=nextModelCheck {
            modelCheckRunning=true
            Task {
                defer {modelCheckRunning=false}
                do {
                    let data=try await api(ControlAPI.checkCodexModels,body:[:])
                    guard !refreshingModels else{return}
                    missingModels=try JSONDecoder().decode(CatalogNotice.self,from:data).missing
                    nextModelCheck=Date().addingTimeInterval(600)
                    if firstNotice("model-system-seen"){
                        quotaResetNotifier.post(title:L("发现新模型"),body:missingModels.joined(separator:", "),models:true)
                    }
                }catch{nextModelCheck=Date().addingTimeInterval(300)}
            }
        }else if visible && firstNotice("model-prompt-seen"){
            Task{await confirmModelRefresh()}
        }
    }
    private func modelAlert(_ title:String,_ detail:String,_ action:String?=nil)->Bool {
        let alert=NSAlert()
        alert.messageText=title
        alert.informativeText=detail
        alert.addButton(withTitle:L(action == nil ? "好":"稍后"))
        if let action {alert.addButton(withTitle:L(action))}
        return alert.runModal() == .alertSecondButtonReturn
    }
    func confirmModelRefresh() async {
        guard !refreshingModels else{return}
        refreshingModels=true
        defer{refreshingModels=false}
        _=firstNotice("model-prompt-seen")
        let names=missingModels.isEmpty ? "":missingModels.joined(separator:", ")+"\n\n"
        guard modelAlert(L("刷新 Codex 模型列表？"),names+L("可用模型取决于当前账号。刷新后可能需要重启 Codex。空闲时将自动重启，有任务时会再次询问。"),"刷新列表") else{return}
        do {
            let data=try await api(ControlAPI.refreshCodexModels,body:["confirmed":true])
            var result=try JSONDecoder().decode(RefreshResult.self,from:data)
            let count=result.count ?? 0
            missingModels.removeAll{result.ids?.contains($0)==true}
            if result.restart=="busy",let token=result.token {
                guard modelAlert(L("列表已刷新，Codex 仍有任务运行"),L("建议完成后手动重启。强制暂停将中断当前任务并暂停已启用的队列监视，之后需要手动继续。"),"强制暂停并重启") else{return}
                let second=try await api(ControlAPI.refreshCodexModels,body:["confirmed":true,"token":token])
                result=try JSONDecoder().decode(RefreshResult.self,from:second)
            }
            let status=L(result.restart=="restarted" ? "已请求重启 Codex":"请在任务结束后手动重启 Codex")
            let unavailable=missingModels.isEmpty ? "":"\n"+L("当前账号暂未返回 {0}",missingModels.joined(separator:", "))
            _=modelAlert(L("已刷新 {0} 个 Codex 模型",count),status+unavailable)
            await refresh()
        }catch{_=modelAlert(L("刷新 Codex 模型列表"),error.localizedDescription)}
    }
}

@MainActor private struct UpdateProgressCard:View {
    @ObservedObject var model:Controller
    let hide:()->Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body:some View {
        let state=model.updateState
        let error=model.preparingUpdate ? nil : (model.updateFailure ?? state?.error)
        let stage=model.preparingUpdate ? "prepare" : (state?.active==true ? (state?.stage ?? (state?.phase=="installing" ? "install":"download")) : state?.phase ?? "prepare")
        let downloadable=stage=="download" || stage=="paused"
        let title=["paused":"下载已暂停","cancelled":"更新已取消","download":"正在下载更新","verify":"正在验证更新","install":"正在安装更新","installed":"更新已完成"][stage] ?? "正在准备更新"
        let bytes=Double(state?.downloaded ?? 0)
        let total=Double(state?.total ?? 0)
        let progress=min(1,bytes/max(1,total))
        VStack(alignment:.leading,spacing:12){
            HStack {
                Image(nsImage:NSApplication.shared.applicationIconImage).resizable().frame(width:24,height:24)
                Text("Context Manager").fontWeight(.medium)
                if let version=state?.version {Text("v"+version).foregroundStyle(.secondary)}
                Spacer()
                Button(action:hide){Image(systemName:"xmark").foregroundStyle(.secondary)}.buttonStyle(.plain)
                    .help(L(stage=="installed" || error != nil ? "关闭":"隐藏进度，继续后台更新"))
            }
            HStack {
                Text(L(error==nil ? title:"更新失败"))
                Spacer()
                if downloadable && total>0 {Text("\(Int(progress*100))%").foregroundStyle(Color.accentColor)}
            }.font(.headline)
            if let error {Text(L(error)).foregroundStyle(.orange).lineLimit(2).help(error)}
            else if downloadable && total>0 {
                ProgressView(value:progress).animation(reduceMotion ? nil:.easeOut(duration:0.3),value:progress)
                Text(String(format:"%.1f / %.1f MB",bytes/1048576,total/1048576)).foregroundStyle(.secondary)
            } else if stage=="installed" {
                ProgressView(value:1.0).tint(.green)
                Text(L("更新已安装，请重开 Codex")).foregroundStyle(.secondary)
            } else if stage != "cancelled" {ProgressView().progressViewStyle(.linear)}
            if error==nil && state?.transfer != nil && (downloadable || stage=="verify"){
                HStack {
                    Spacer()
                    Button(L("取消更新")){model.updateCommand("cancel")}
                    if downloadable {
                        Button(L(stage=="paused" ? "继续":"暂停下载")){model.updateCommand(stage=="paused" ? "resume":"pause")}
                    }
                }
            }
        }.monospacedDigit().padding(20).frame(width:360,height:208,alignment:.topLeading)
         .background(.regularMaterial,in:RoundedRectangle(cornerRadius:22))
    }
}
