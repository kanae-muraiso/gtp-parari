"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type FormEvent } from "react";
import Link from "next/link";
import { classRequest } from "@/lib/classRequests";
import { classMeetingUrl, classSchedule, compareClassWeeklySchedule, type ClassManagement, type SchoolClass } from "@/lib/classes";
import { supabase } from "@/lib/supabaseClient";
import ClassHomePageContent from "./ClassHomePageContent";
import { starterClassHomeSsot } from "@/lib/classHomePage";
import { classCalendarToday, classCalendarDays, generateClassDays, shiftCalendarMonth } from "@/lib/classCalendar";
import { classEventDate, type ClassEvent, type ClassEventKind } from "@/lib/classEvents";
import { defaultClassSlotSettings, type ClassProduct, type NamedClassProduct } from "@/lib/classProduct";
import ClassProductPanel from "@/components/parari/manage/ClassProductPanel";
import ClassSlotSettingsPanel from "@/components/parari/manage/ClassSlotSettingsPanel";
import ClassCalendarPanel from "@/components/parari/manage/ClassCalendarPanel";
import ClassRecruitmentPanel, { type ClassRecruitmentData } from "@/components/parari/manage/ClassRecruitmentPanel";
import type { RecruitmentMailPreviewData } from "./ClassRecruitmentMailPreview";
import { parseBriefingDesign, type BriefingDesign } from "@/lib/classBriefingWorkflow";
import ClassAdmissionBlueprint from "@/components/parari/manage/ClassAdmissionBlueprint";
import ClassAdmissionsPanel from "@/components/parari/manage/ClassAdmissionsPanel";
import ClassBusinessFrontPanel from "@/components/parari/manage/ClassBusinessFrontPanel";
import ClassEventsPanel from "@/components/parari/manage/ClassEventsPanel";
import ClassSalesPanel from "./ClassSalesPanel";
import ClassOperationWorkspace from "./ClassOperationWorkspace";
import ClassServiceLabelSettings from "./ClassServiceLabelSettings";
import ClassCourseRecruitmentPanel from "./ClassCourseRecruitmentPanel";
import ClassRecruitmentFlowWorkspace,{ClassServiceQualification} from "./ClassRecruitmentFlowWorkspace";
import {flowOrder, initialFlow, parseFlowDraft, stepLabel, type FlowTarget, type FlowStep, type FlowDraft} from "@/lib/classRecruitmentFlowDesign";
import {legacyBusinessModel,parseBusinessModel,visibleServiceKinds,type ClassBusinessModel,type ServiceKind} from "@/lib/classBusinessModel";
import {defaultServiceLabels,readServiceLabels,defaultPatternLabels,readPatternLabels,defaultRoleLabels,readRoleLabels,type RoleLabels,type ServiceLabels,type PatternLabels} from "@/lib/classServiceLabels";
import ClassBCheckoutPanel from "@/components/parari/billing/ClassBCheckoutPanel";
import ClassWorkspaceHome, {classAreaForTab,type ClassWorkspaceTab} from "./ClassWorkspaceHome";
import ClassMonthlyAccountingPanel from "./ClassMonthlyAccountingPanel";
import StudioCreateEntry from "@/components/parari/navigation/StudioCreateEntry";

type Business={id:string;name:string;business_type:"school"|"studio"|"other";archived_at?:string|null};
type HomeDraft={wizard:Record<string,unknown>;sales_answers:string[];landing_page_id:string|null;revision:number};
type OwnerDetails={
  draft:HomeDraft;pages:{id:string;title:string;visibility:string|null;is_public:boolean}[];
  published:boolean;recruitment:{enabled:boolean;public_id:string;route:string}|null;
};
type Tab=ClassWorkspaceTab;
type Selection={kind:"business"|"course"|"class";id:string};
type FlowFocus="recruitment"|"agreement"|"blueprint"|"admissions";
type FirstDraft={
  name:string;cadence:"weekly"|"monthly";date:string;time:string;duration:string;
  delivery:"onsite"|"online"|"hybrid";location:string;meetingUrl:string;
  feeMode:"monthly"|"per_visit";fee:string;monthlyVisits:string;capacity:string;audience:"adult"|"minor";
};
const field="block min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base";
const button="min-h-11 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-medium disabled:opacity-50";
const primary="min-h-11 rounded-lg bg-sky-800 px-4 py-2 text-base font-semibold text-white disabled:opacity-50";
const panel="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5";
const addButton="min-h-11 shrink-0 rounded-lg border border-sky-200 bg-white px-2.5 text-sm font-semibold text-sky-900 disabled:opacity-50";
const settingEntries=[["business","事業の基本情報"],["names","呼び方・提供パターン"],["contract","CLASSの利用契約"],["payment","販売・決済"]] as const;
const firstDraft=():FirstDraft=>({name:"",cadence:"weekly",date:classCalendarToday(),time:"",duration:"60",delivery:"onsite",
  location:"",meetingUrl:"",feeMode:"monthly",fee:"0",monthlyVisits:"4",capacity:"10",audience:"adult"});
const firstQuestions=[
  ["クラスの名前","まず、どんなクラスを開きますか？"],
  ["開催日時・繰り返し","いつ、どのくらいの頻度で開催しますか？"],
  ["開催場所","どこで開催しますか？"],
  ["受講費用","費用はいくらですか？"],
  ["定員・対象者","何人まで参加できますか？"],
  ["確認","この内容でクラスを作りますか？"],
] as const;
const money=(fee:number|undefined|null)=>fee==null?"未設定":fee.toLocaleString("ja-JP")+"円";

export default function ClassUnifiedWorkspace(){
  const [businesses,setBusinesses]=useState<Business[]>([]);
  const [business,setBusiness]=useState("");
  const [model,setModel]=useState<ClassBusinessModel>(legacyBusinessModel);
  const [settingsFocus,setSettingsFocus]=useState<"business"|"names"|"contract"|"payment"|null>(null);
  const [recruitPageKey,setRecruitPageKey]=useState<string|null>(null);
  const [focusRecruitmentTargetKey,setFocusRecruitmentTargetKey]=useState<string|null>(null);
  const [designReturnRecruitmentKey,setDesignReturnRecruitmentKey]=useState<string|null>(null);
  const [recruitService,setRecruitService]=useState<{kind:ServiceKind;id:string}|null>(null);
  const [legacyRecruit,setLegacyRecruit]=useState(false);
  const preview=process.env.NEXT_PUBLIC_VERCEL_ENV==="preview";
  const [serviceLabels,setServiceLabels]=useState<ServiceLabels>(defaultServiceLabels);
  const [patternLabels,setPatternLabels]=useState<PatternLabels>(defaultPatternLabels);
  const [briefingMailDesign,setBriefingMailDesign]=useState<{schoolId:string;design:BriefingDesign|null}|null>(null);
  const [roleLabels,setRoleLabels]=useState<RoleLabels>(defaultRoleLabels);
  const [labelsLoaded,setLabelsLoaded]=useState(false);
  const [schoolName,setSchoolName]=useState("");
  const [businessKind,setBusinessKind]=useState<Business["business_type"]>("school");
  const [editingBusinessName,setEditingBusinessName]=useState("");
  const [showCreateBusiness,setShowCreateBusiness]=useState(false);
  const [management,setManagement]=useState<ClassManagement|null>(null);
  const [products,setProducts]=useState<NamedClassProduct[]>([]);
  const [details,setDetails]=useState<OwnerDetails|null>(null);
  const [recruitment,setRecruitment]=useState<ClassRecruitmentData|null>(null);
  const [tab,setTab]=useState<Tab>("home");
  const [initialOperationView,setInitialOperationView]=useState<"communications"|undefined>();
  const initialTabLoaded=useRef(false);
  const [selected,setSelected]=useState<Selection|null>(null);
  const [first,setFirst]=useState<FirstDraft>(firstDraft);
  const [firstStep,setFirstStep]=useState(0);
  const [firstActive,setFirstActive]=useState(false);
  const [newCourse,setNewCourse]=useState(false);
  const [designStage,setDesignStage]=useState<"calendar"|"staff"|"services"|"settings"|null>(null);
  const [calendarStaff,setCalendarStaff]=useState("");
  const [calendarFacility,setCalendarFacility]=useState("");
  const [lessonMenuId,setLessonMenuId]=useState("new");
  const [editLessons,setEditLessons]=useState<"staff"|"menus"|null>(null);
  const [chooseCourse,setChooseCourse]=useState(false);
  const [eventDesign,setEventDesign]=useState<{kind:ClassEventKind;id?:string;date?:string}|null>(null);
  const [designEvents,setDesignEvents]=useState<ClassEvent[]>([]);
  const [designWorkshops,setDesignWorkshops]=useState<ClassEvent[]>([]);
  const [designError,setDesignError]=useState("");
  const [designLoading,setDesignLoading]=useState(false);
  const [canDesignEvents,setCanDesignEvents]=useState(false);
  const [newSlot,setNewSlot]=useState<{id:string;productId:string}|null>(null);
  const [flowFocus,setFlowFocus]=useState<FlowFocus>("recruitment");
  const [pageBusy,setPageBusy]=useState(false);
  const [welcome,setWelcome]=useState("");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [refreshKey,setRefreshKey]=useState(0);
  const [editorKey,setEditorKey]=useState(0);

  const [serviceView,setServiceView]=useState<"overview"|"lesson"|"course"|"workshop"|"event">("overview");
  const categoryLabels = [["lesson",patternLabels.appointment],["course",patternLabels.recurring],["workshop",patternLabels.fixedSeries],["event",patternLabels.single]] as const;
  const hiddenCategories = String(details?.draft.wizard.hiddenDesignCategories ?? "").split(",");
  async function toggleCategory(kind: string) {
    if (!details || busy) return;
    const next = hiddenCategories.includes(kind) ? hiddenCategories.filter(item => item !== kind) : [...hiddenCategories, kind];
    const wizard = { ...details.draft.wizard, hiddenDesignCategories: next.filter(Boolean).join(",") };
    setBusy(true);setError("");
    try {
      const saved = await classRequest<{revision:number}>("/onboarding?school="+business,{
        action:"saveWizard",revision:details.draft.revision,wizard,
      });
      setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "カテゴリーを保存できませんでした。");
    } finally { setBusy(false); }
  }

  async function archiveBusiness(id:string,name:string) {
    if (busy || !window.confirm("「"+name+"」を事業一覧から削除しますか？ 事業のデータは保管されます。")) return;
    setBusy(true);setError("");
    try {
      await classRequest("",{action:"archiveBusiness",id});
      setBusinesses(items=>items.filter(item=>item.id!==id));
      if(business===id)selectBusiness("");
      setNotice("事業を一覧から削除しました。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "事業を削除できませんでした。");
    } finally { setBusy(false); }
  }
  const refresh=useCallback(()=>setRefreshKey(k=>k+1),[]);
  const clearRecruitmentTargetFocus=useCallback(()=>setFocusRecruitmentTargetKey(null),[]);
  function selectBusiness(id:string){
    initialTabLoaded.current=false;
    window.history.replaceState(null,"",id?"/my/class-onboarding?business="+encodeURIComponent(id):"/my/class-onboarding");
    setBusiness(id);setModel(legacyBusinessModel);setSettingsFocus(null);setRecruitService(null);setLegacyRecruit(false);setServiceLabels(defaultServiceLabels);setPatternLabels(defaultPatternLabels);setRoleLabels(defaultRoleLabels);setLabelsLoaded(false);setManagement(null);setDetails(null);setRecruitment(null);setProducts([]);setDesignEvents([]);setDesignWorkshops([]);setCanDesignEvents(false);setDesignError("");setLoading(Boolean(id));
    setDesignStage(null);setServiceView("overview");setCalendarStaff("");setCalendarFacility("");setEditLessons(null);setNewCourse(false);setChooseCourse(false);setEventDesign(null);setShowCreateBusiness(false);
    setSelected(id?{kind:"business",id}:null);
    setFirstActive(false);setNewSlot(null);setTab("home");setError("");setNotice("");
  }

  useEffect(()=>{
    const requested=new URLSearchParams(window.location.search).get("business")??"";
    const params=new URLSearchParams(window.location.search);
    const requestedView=params.get("view")==="communications"?"communications":undefined;
    setInitialOperationView(requestedView);
    setBusiness(requested);setSelected(requested?{kind:"business",id:requested}:null);
    if(params.get("tab")==="operation"&&requestedView)setTab("operation");
    const controller=new AbortController();
    void classRequest<{businesses:Business[]}>("?businesses=1",undefined,controller.signal)
      .then(data=>{if(!controller.signal.aborted){const active=data.businesses.filter(item=>!item.archived_at);setBusinesses(active);if(requested&&!active.some(item=>item.id===requested))selectBusiness("");setLoading(false);}})
      .catch(cause=>{if(!controller.signal.aborted){setError(cause instanceof Error?cause.message:"事業一覧を取得できませんでした。");setLoading(false);}});
    return ()=>controller.abort();
  },[]);

  useEffect(()=>{
    if(!business)return;
    const controller=new AbortController();
    setLoading(true);
    void Promise.all([
      classRequest<ClassManagement>("",undefined,controller.signal),
      classRequest<{products:NamedClassProduct[]}>("?product=1",undefined,controller.signal),
      classRequest<OwnerDetails>("/onboarding?school="+business,undefined,controller.signal),
      classRequest<ClassRecruitmentData>("/recruitment",undefined,controller.signal),
    ]).then(([m,p,d,r])=>{
      if(controller.signal.aborted)return;
      if(m.school?.id!==business)throw new Error("表示中の事業を確認できませんでした。");
      setManagement(m);setProducts(p.products);setDetails(d);setRecruitment(r);
      if(!initialTabLoaded.current){
        initialTabLoaded.current=true;
        const startTab=d.draft.wizard?.classStartTab;
        if(startTab==="classes"||startTab==="operation")setTab(startTab);
      }
      const saved=parseBusinessModel(d.draft.wizard?.businessModel);
      let local:ClassBusinessModel|null=null;
      if(preview)try{local=parseBusinessModel(sessionStorage.getItem("class-model:"+business));}catch{}
      setModel(local??saved??legacyBusinessModel);
      setEditingBusinessName(m.school?.name??"");
      setWelcome(typeof d.draft.wizard?.welcome==="string"?d.draft.wizard.welcome:"");
      setLoading(false);
    }).catch(cause=>{
      if(!controller.signal.aborted){setError(cause instanceof Error?cause.message:"事業を読み込めませんでした。");setLoading(false);}
    });
    return ()=>controller.abort();
  },[business,refreshKey]);

  useEffect(()=>{
    if(!business)return;
    const controller=new AbortController();
    setLabelsLoaded(false);
    void classRequest<{settings:{labels:unknown};briefingDesign?:unknown}>("/admissions?settings=1",undefined,controller.signal).then(data=>{
      if(!controller.signal.aborted){setBriefingMailDesign({schoolId:business,design:parseBriefingDesign(data.briefingDesign)});let raw=data.settings.labels;if(preview)try{const local=sessionStorage.getItem("class-labels:"+business);if(local)raw={...(raw as Record<string,unknown>),...JSON.parse(local)};}catch{}setServiceLabels(readServiceLabels(raw));setPatternLabels(readPatternLabels(raw));setRoleLabels(readRoleLabels(raw));setLabelsLoaded(true);}
    }).catch(()=>{if(!controller.signal.aborted)setLabelsLoaded(false);});
    return ()=>controller.abort();
  },[business,refreshKey]);
  useEffect(()=>{
    if(!business)return;
    const controller=new AbortController();
    setDesignLoading(true);setDesignError("");setCanDesignEvents(false);
    void Promise.all([
      classRequest<{events:ClassEvent[];canCreateEvents:boolean}>("/events?kind=event",undefined,controller.signal),
      classRequest<{events:ClassEvent[];canCreateEvents:boolean}>("/events?kind=workshop",undefined,controller.signal)
    ]).then(([events,workshops])=>{
      if(controller.signal.aborted)return;
      setDesignEvents(events.events);setDesignWorkshops(workshops.events);setCanDesignEvents(events.canCreateEvents&&workshops.canCreateEvents);setDesignLoading(false);
    }).catch(cause=>{if(!controller.signal.aborted){setDesignError(cause instanceof Error?cause.message:"講習会・イベントの構成を取得できませんでした。");setDesignLoading(false);}});
    return ()=>controller.abort();
  },[business,tab,refreshKey]);
  function resetDesign(){
    setEditLessons(null);setFirstActive(false);setNewSlot(null);setNewCourse(false);setChooseCourse(false);setEventDesign(null);setError("");setNotice("");
  }
  function pickDesign(kind:Selection["kind"],id:string){
    resetDesign();setSelected({kind,id});setEditorKey(k=>k+1);
  }
  function openServiceEntry(kind:"course"|"lesson"|"workshop"|"event",id:string){
    resetDesign();setServiceView(kind);
    if(kind==="lesson"){setEditLessons("menus");setLessonMenuId(id);return;}
    if(kind==="course"){setSelected({kind:"course",id});setEditorKey(k=>k+1);return;}
    setEventDesign({kind,id});
  }
  function addClassToCourse(id:string){
    pickDesign("course",id);setNewSlot({id:crypto.randomUUID(),productId:id});
  }
  function startClass(){
    resetDesign();
    if(products.length===1)addClassToCourse(products[0].id);
    else if(products.length>1)setChooseCourse(true);
    else{setFirstActive(true);setFirstStep(0);setFirst(firstDraft());}
  }

  async function createBusiness(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      const id=crypto.randomUUID();
      await classRequest("",{action:"createBusiness",id,name:schoolName.trim(),businessType:businessKind});
      setBusinesses(old=>[...old,{id,name:schoolName.trim(),business_type:businessKind}]);
      setShowCreateBusiness(false);selectBusiness(id);setTab("settings");
    }catch(cause){setError(cause instanceof Error?cause.message:"事業を作成できませんでした。");}
    finally{setBusy(false);}
  }

  const school=management?.school;
  const requiresStudioSetup=!business&&error.includes("STUDIOの利用を開始してください");
  const facilities=readFacilities(details?.draft.wizard.facilities);
  const facilityHours=readFacilityHours(details?.draft.wizard.facilityHours);
  const lessonDesign=readLessonDesign(details?.draft.wizard.personalLessonDesign);
  const designStaff=lessonDesign.staff;
  const calendarHours=readCalendarHours(details?.draft.wizard.calendarHours)??lessonDesign.hours??defaultLessonHours;
  const slots=school?.classes??[];
  const archivedServiceRefs=new Set(readArchivedServiceRefs(details?.draft.wizard.archivedServiceRefs));
  const isServiceArchived=(kind:string,id:string)=>archivedServiceRefs.has(kind+":"+id);
  const activeProducts=products.filter(product=>!isServiceArchived("course",product.id));
  const activeLessonMenus=lessonDesign.menus.filter(menu=>!isServiceArchived("lesson",menu.id));
  const activeWorkshops=designWorkshops.filter(item=>!isServiceArchived("workshop",item.id));
  const activeEvents=designEvents.filter(item=>!isServiceArchived("event",item.id));
  const archivedServiceEntries=[
    ...products.filter(item=>isServiceArchived("course",item.id)).map(item=>({kind:"course" as const,id:item.id,title:item.name})),
    ...lessonDesign.menus.filter(item=>isServiceArchived("lesson",item.id)).map(item=>({kind:"lesson" as const,id:item.id,title:item.name.trim()||"無題の個人レッスン"})),
    ...designWorkshops.filter(item=>isServiceArchived("workshop",item.id)).map(item=>({kind:"workshop" as const,id:item.id,title:item.title})),
    ...designEvents.filter(item=>isServiceArchived("event",item.id)).map(item=>({kind:"event" as const,id:item.id,title:item.title})),
  ];
  const activeProduct=selected?.kind==="course"?products.find(p=>p.id===selected.id):
    selected?.kind==="class"?products.find(p=>p.id===slots.find(s=>s.id===selected.id)?.product_id):null;
  const activeSlot=selected?.kind==="class"?slots.find(s=>s.id===selected.id):undefined;
  const existingCourseDurations = new Set(slots.filter(slot=>slot.product_id===activeProduct?.id)
    .map(slot=>slot.duration_minutes).filter((duration): duration is number=>typeof duration==="number"&&duration>=5&&duration<=480));
  const [existingCourseDuration] = existingCourseDurations;
  const newClassDefaults = activeProduct?.design.slotDefaults ?? (existingCourseDurations.size===1 ?
    {...defaultClassSlotSettings,duration:existingCourseDuration} : defaultClassSlotSettings);
  const childSlots=activeSlot?slots.filter(s=>s.schedule_rules?.parentSlotId===activeSlot.id):[];
  const audienceProducts=management?.products??[];
  const chosenLabel=firstActive?"新しい"+serviceLabels.class:newSlot?serviceLabels.class+"の追加":
    selected?.kind==="course"?(activeProduct?.name??serviceLabels.course):
    selected?.kind==="class"?(activeSlot?.name??serviceLabels.class):(school?.name??"事業");
  

  async function completeClassSettings(){
    if(!business||!details||busy)return;
    setBusy(true);setError("");setNotice("");
    const wizard={...details.draft.wizard,classSettingsComplete:true};
    try{
      const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{action:"saveWizard",revision:details.draft.revision,wizard});
      setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
      setNotice("設定を完了しました。サービス設計を開けます。");
    }catch(cause){setError(cause instanceof Error?cause.message:"設定を完了できませんでした。");}
    finally{setBusy(false);}
  }

  async function archiveService(kind:"course"|"lesson"|"workshop"|"event",id:string,title:string,archived:boolean){
    if(!business||!details||busy)return;
    if(archived&&!window.confirm("「"+title+"」を提供終了にしますか？ 一覧と募集導線から外しますが、開催クラス・申込履歴・保存済みフローは削除しません。公開中の受付は別途終了してください。"))return;
    setBusy(true);setError("");setNotice("");
    const refs=new Set(readArchivedServiceRefs(details.draft.wizard.archivedServiceRefs));
    const key=kind+":"+id;
    if(archived)refs.add(key);else refs.delete(key);
    const wizard={...details.draft.wizard,archivedServiceRefs:JSON.stringify([...refs])};
    try{
      const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{action:"saveWizard",revision:details.draft.revision,wizard});
      setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
      setNotice(archived?"サービスを提供終了にし、履歴を残しました。":"サービスを一覧に戻しました。保存済みの導線も復元されています。");
    }catch(cause){setError(cause instanceof Error?cause.message:"サービスの状態を保存できませんでした。");}
    finally{setBusy(false);}
  }

  async function renameBusiness(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!school || busy || editingBusinessName.trim()===school.name)return;
    setBusy(true);setError("");setNotice("");
    try{
      await classRequest("",{action:"renameBusiness",name:editingBusinessName.trim(),expectedName:school.name});
      setBusinesses(items=>items.map(item=>item.id===business?{...item,name:editingBusinessName.trim()}:item));
      setNotice("事業名を変更しました。");
      refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"事業名の変更に失敗しました。");}
    finally{setBusy(false);}
  }


  async function createFirstClass(){
    if(!business||busy)return;
    const duration=Number(first.duration),fee=Number(first.fee);
    const visits=Number(first.monthlyVisits),capacity=Number(first.capacity);
    const day=new Date(first.date+"T00:00:00Z");
    if(!first.name.trim()||!first.time||!Number.isInteger(duration)||duration<5||duration>480||
      !Number.isInteger(fee)||fee<0||fee>1000000||!Number.isInteger(visits)||visits<1||visits>100||
      !Number.isInteger(capacity)||capacity<1||capacity>1000||
      !first.date||Number.isNaN(day.getTime())||day.toISOString().slice(0,10)!==first.date||
      (first.delivery!=="online"&&!first.location.trim())||
      (first.delivery!=="onsite"&&!/^https:\/\//.test(first.meetingUrl))){
      setError("クラス名・初回日時・場所・費用・定員を確認してください。");return;
    }
    setBusy(true);setError("");setNotice("");
    const productId=crypto.randomUUID();
    const classId=crypto.randomUUID();
    const design:ClassProduct={
      applicationRoute:"direct",reviewPolicy:"operator",testPolicy:"none",termsRequired:false,termsText:"",paymentMethods:fee>0?["onsite"]:[],
      audience:first.audience,classIds:[],description:"",capacity,monthlyFee:first.feeMode==="monthly"?fee:0,monthlyVisits:first.feeMode==="monthly"?visits:1,
      booking:first.feeMode==="monthly"?"fixed":"flexible",extraFee:null,makeup:"none",makeupExpiry:"next_month",walkInFee:first.feeMode==="per_visit"?fee:null,
      slotDefaults:{duration,delivery:first.delivery,location:first.location.trim()},
    };
    try {
      await classRequest("",{action:"saveContentProduct",productId,name:first.name.trim(),design});
      try {
        await classRequest("",{action:"create",classId,name:first.name.trim(),schoolName:school?.name,
          date:first.date,time:first.time,cadence:first.cadence,location:first.location,
          delivery:first.delivery,meetingUrl:first.meetingUrl,duration,productId,feeOverride:""});
      }catch(cause){
        setFirstActive(false);setSelected({kind:"course",id:productId});
        setNotice("コースの内容と料金は保存されましたが、開催日時の登録は完了していません。コースから開催枠を追加してください。");
        setError(cause instanceof Error?cause.message:"開催日時を保存できませんでした。");
        refresh();return;
      }
      setFirstActive(false);setFirstStep(0);setFirst(firstDraft());
      setSelected({kind:"class",id:classId});setEditorKey(k=>k+1);
      setDesignDirty(false);
      setNotice("定期開催するクラスが完成しました。いつでも選択して変更できます。");
      refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"クラスを保存できませんでした。");}
    finally{setBusy(false);}
  }
  function patchFirst<K extends keyof FirstDraft>(key:K,value:FirstDraft[K]){
    setFirst(old=>({...old,[key]:value}));setError("");
  }
  async function saveSlotRows(rows:object[]){
    if(busy)return false;
    setBusy(true);setError("");setNotice("");
    try{await classRequest("",{action:"saveSlotRows",rows});setNotice("開催日時・場所を保存しました。");refresh();return true;}
    catch(cause){setError(cause instanceof Error?cause.message:"開催枠を保存できませんでした。");return false;}
    finally{setBusy(false);}
  }
  async function createHomePage(){
    if(!business||!school||pageBusy)return;
    setPageBusy(true);setError("");setNotice("");
    try{
      const session=await supabase.auth.getSession();
      const token=session.data.session?.access_token;
      if(!token)throw new Error("ログインが必要です。");
      const title=school.name+"のご案内";
      const response=await fetch("/api/works/create",{
        method:"POST",cache:"no-store",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
        body:JSON.stringify({
          createRequestId:crypto.randomUUID(),
          stableSlug:"class-page-"+crypto.randomUUID().slice(0,12),
          template:{kind:"page",initialTitle:title,ssot:starterClassHomeSsot(school.name,business,welcome,services.map(service=>service.title))},
        }),
      });
      const data=await response.json();
      if(!response.ok||!data.ok||!data.id)throw new Error(data.message||"紹介ページを作成できませんでした。");
      try{
        await classRequest("/onboarding?school="+business,{action:"bindPage",revision:details?.draft.revision??0,pageId:data.id});
        setNotice("紹介PAGEを作成して教室に関連付けました。通常のPARARIエディタで編集できます。");
      }catch(cause){
        setError("PAGE自体は作成されました。教室への関連付けが未完了です。もう一つ作成せず、再読み込みしてください。"+
          (cause instanceof Error?cause.message:""));
      }
      refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"紹介PAGEを作成できませんでした。");}
    finally{setPageBusy(false);}
  }
  async function linkExistingPage(id:string){
    if(!business||!details||busy)return;
    setBusy(true);setError("");
    try{await classRequest("/onboarding?school="+business,{action:"bindPage",revision:details.draft.revision,pageId:id});
      setNotice("作成済みの紹介PAGEを教室に結び付けました。");refresh();}
    catch(cause){setError(cause instanceof Error?cause.message:"関連付けできませんでした。");}
    finally{setBusy(false);}
  }
  const flow=(recruitment?.recruitment?.route==="briefing"
    ? ["説明会を予約","説明会・体験","入会申込","確認・名簿登録"]
    : ["募集ページ","入会申込","同意・支払","確認・名簿登録"]);
  const flowAction:FlowFocus[]=["recruitment","blueprint","agreement","admissions"];
  const roster=management?.roster??[];
  const area=classAreaForTab(tab);
  const editingDesign=Boolean(editLessons||firstActive||newCourse||chooseCourse||newSlot||eventDesign||(selected&&selected.kind!=="business"));
  const [designDirty,setDesignDirty]=useState(false);
  const [pendingDesignExit,setPendingDesignExit]=useState<(()=>void)|null>(null);
  const exitDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(pendingDesignExit&&!exitDialog.current?.open)exitDialog.current?.showModal();
  },[pendingDesignExit]);
  useEffect(()=>{
    if(!designDirty)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[designDirty]);
  function leaveDesign(action:()=>void) {
    if(designDirty){setPendingDesignExit(()=>action);return;}
    action();
  }
  function backDesign(){setDesignDirty(false);resetDesign();setSelected({kind:"business",id:business});window.scrollTo(0,0);}
  const referenceKind=editLessons==="menus"?"lesson":eventDesign?.kind??"course";
  const referenceTitle=categoryLabels.find(([kind])=>kind===referenceKind)?.[1]??"サービス";
  const referenceEvents=referenceKind==="workshop"?designWorkshops:designEvents;
  const breadcrumbService=editingDesign&&editLessons!=="staff" ? referenceKind :
    serviceView!=="overview" ? serviceView : null;
  const breadcrumbServiceLabel=categoryLabels.find(([kind])=>kind===breadcrumbService)?.[1];
  const scheduleDesignPath = eventDesign
    ? [referenceEvents.find(event => event.id === eventDesign.id)?.title ?? "新規作成"]
    : activeProduct && (newSlot || activeSlot)
      ? [activeProduct.name, activeSlot?.name ?? serviceLabels.class + "の追加"]
      : [];
  const designStageLabel=designStage==="calendar"?"カレンダー":designStage==="staff"?"スタッフ・施設の準備":
    designStage==="services"?"サービス設計":designStage==="settings"?"設定":null;
  const settingsLabel=settingEntries.find(([id])=>id===settingsFocus)?.[1];
  const classSettingsComplete=details?.draft.wizard.classSettingsComplete===true;
  function navigateDesignPath(stage: typeof designStage, category: typeof serviceView = "overview") {
    go("classes");
    setDesignStage(stage);
    setServiceView(category);
  }
  const designTitle=editLessons==="staff"?"スタッフ設定":editLessons==="menus"?"個人レッスン":firstActive?serviceLabels.class+"を作る":newCourse?serviceLabels.course+"を作る":chooseCourse?serviceLabels.course+"を選ぶ":newSlot?serviceLabels.class+"を追加する":eventDesign?eventDesign.id?(eventDesign.kind==="event"?designEvents:designWorkshops).find(e=>e.id===eventDesign.id)?.title??serviceLabels[eventDesign.kind]:serviceLabels[eventDesign.kind]+"を作る":chosenLabel;
  const kinds=visibleServiceKinds(model,[...(activeProducts.length||slots.length?["course" as const]:[]),...(activeWorkshops.length?["workshop" as const]:[]),...(activeEvents.length?["event" as const]:[])]);
  const services=kinds.flatMap<{kind:ServiceKind;id:string;title:string;detail:string}>(kind=>kind==="course"?activeProducts.map(p=>({kind,id:p.id,title:p.name,detail:"受講申込"})):(kind==="workshop"?activeWorkshops:activeEvents).map(e=>({kind,id:e.id,title:e.title,detail:e.status==="draft"?"下書き":e.status==="open"?"公開中":"受付終了"})));
  const currentCourse=products.find(p=>p.id===recruitService?.id);
  const savedCourseFlows=(()=>{try{const raw=details?.draft.wizard.classRecruitmentFlows;const parsed=typeof raw==="string"?JSON.parse(raw):{};return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed as Record<string,Partial<FlowDraft>>:{};}catch{return {};}})();
  function courseSettings(product:NamedClassProduct):Partial<ClassProduct>{
    const saved=savedCourseFlows["course:"+product.id];
    const paymentMethod=saved?.config?.payment?.method;
    const legacyPayment=saved?.payment==="onsite"?["onsite" as const]:paymentMethod==="transfer"?["bank_transfer" as const]:saved?.payment==="before"||saved?.payment==="recurring"?["credit_card" as const]:[];
    return {
      applicationRoute:product.design.applicationRoute??(saved?.route==="briefing"?"briefing_then_apply":saved?.route==="direct"?"direct":undefined),
      reviewPolicy:product.design.reviewPolicy??(saved?.confirmation==="review"?"operator":saved?.confirmation==="automatic"?"automatic":undefined),
      testPolicy:product.design.testPolicy??(saved?.test?"required":"none"),
      termsRequired:product.design.termsRequired??Boolean(saved?.terms||saved?.order?.includes("terms")),
      termsText:product.design.termsText??saved?.terms??"",
      paymentMethods:product.design.paymentMethods??(legacyPayment.length?legacyPayment:undefined),
    };
  }
  function courseDesignReady(product:NamedClassProduct){
    const design=product.design;
    const fee=design.walkInFee??design.monthlyFee??0;
    return design.applicationRoute!==undefined&&design.reviewPolicy!==undefined&&design.testPolicy!==undefined&&
      design.termsRequired!==undefined&&design.termsText!==undefined&&design.paymentMethods!==undefined&&
      (!design.termsRequired||Boolean(design.termsText.trim()))&&(!fee||design.paymentMethods.length>0);
  }
  const flowTargets:FlowTarget[]=[
    ...(model.membership?[{kind:"membership" as const,id:business,title:"事業への入会"}]:[]),
    ...activeLessonMenus.map((menu):FlowTarget=>{
      const prices=menu.prices.filter(([,yen])=>Number.isFinite(yen)&&yen>=0);
      const paid=prices.some(([,yen])=>yen>0);
      return {
        kind:"lesson",id:menu.id,title:menu.name.trim()||"無題の個人レッスン",
        participationGuide:menu.description.trim()||undefined,
        participationSchedule:menu.times.map(time=>`${["日","月","火","水","木","金","土"][time.weekday]??""} ${time.start}〜${time.end}`),
        paid,priceText:prices.length?prices.map(([minutes,yen])=>`${minutes}分 ${money(yen)}`).join("・"):undefined,
        defaultPayment:paid?"onsite":"free",
      };
    }),
    ...services.map((s):FlowTarget=>{
      if(s.kind==="course"){
        const p=products.find(p=>p.id===s.id);
        const fee=p?.design.walkInFee??p?.design.monthlyFee??0;
        const participationSchedule=slots.filter(slot=>slot.product_id===s.id).sort(compareClassWeeklySchedule).map(slot=>
          [slot.name, classSchedule(slot), slot.delivery==="online"?"オンライン":slot.location].filter(Boolean).join(" · "));
        const settings=p?courseSettings(p):{};
        const paymentMethod=settings.paymentMethods?.[0];
        const defaultPayment=fee<=0?"free" as const:paymentMethod==="bank_transfer"?"before" as const:paymentMethod==="credit_card"?(p?.design.walkInFee!=null?"before" as const:"recurring" as const):paymentMethod==="onsite"?"onsite" as const:p?.design.walkInFee!=null?"onsite" as const:"recurring" as const;
        return {...s,description:p?.design.description??"",participationSchedule,participationGuide:p?.design.walkInFee==null?p?.design.participationGuide:undefined,audience:p?.design.audience,paid:fee>0,priceText:(p?.design.walkInFee!=null?"1回 ":"月額 ")+money(fee),defaultPayment,designReady:p?courseDesignReady(p):false,
          applicationRoute:settings.applicationRoute,reviewPolicy:settings.reviewPolicy,testPolicy:settings.testPolicy,termsRequired:settings.termsRequired,termsText:settings.termsText,paymentMethods:settings.paymentMethods,
          classNames:slots.filter(c=>c.product_id===s.id).map(c=>c.name)};
      }
      const event=(s.kind==="event"?designEvents:designWorkshops).find(e=>e.id===s.id);
      const fee=event?.payment_amount??0;
      const participationSchedule=event ? (event.class_event.sessions ?? [event.class_event]).map(session=>
        [classEventDate(session.startsAt),session.location].filter(Boolean).join(" · ")) : [];
      return {...s,description:event?.description??"",participationSchedule,participationGuide:event?.payment_method==="none"?event.class_event.participationGuide:undefined,paid:fee>0,priceText:fee>0?money(fee):"無料",defaultPayment:fee<=0?"free":event?.payment_method==="on_site"?"onsite":"before"};
    })
  ];
  const bookingSettings = <ClassRecruitmentPanel view="settings" classes={slots} focusBooking hidePublication
    onOpenSettings={()=>{}} onSaved={refresh}/>;
  const mailPreview:RecruitmentMailPreviewData|undefined=school ? {
    school:school.name,schoolId:business,origin:typeof window==="undefined"?"https://www.parari.app":window.location.origin,
    booking:recruitment?.recruitment&&briefingMailDesign?.schoolId===business ? {
      kind:recruitment.recruitment.kind, confirmationText:recruitment.recruitment.confirmation_text,
      design:briefingMailDesign.design, slots:recruitment.available.map(slot=>{
        const saved=recruitment.slots.find(item=>item.id===slot.id);
        return {id:slot.id,startsAt:slot.starts_at,channel:saved ? slot.channel : undefined,location:saved?.location,
          duration:saved?.duration_minutes,meetingUrl:classMeetingUrl(saved?.meeting_url)};
      }),
    } : undefined,
    services:Object.fromEntries(flowTargets.filter(target=>target.kind!=="membership").map(target=>{
      const event=(target.kind==="workshop"?designWorkshops:designEvents).find(item=>item.id===target.id);
      const product=products.find(item=>item.id===target.id);
      const candidates=slots.filter(slot=>slot.product_id===target.id);
      return [recruitmentPageKey(target),{title:target.title,audience:target.audience,guide:target.participationGuide,
        event:event?.class_event,eventId:event?.id,free:event?.payment_method==="none",
        needsBooking:product?.design.booking==="flexible",
        lessons:candidates.map(lesson=>({name:lesson.name,startsAt:lesson.starts_at.slice(0,5),
          location:lesson.delivery==="online"?"オンライン（受講者ページから参加）":lesson.location}))}];
    })),
  } : undefined;
  const recruitmentPageTitle = flowTargets.find(target => recruitmentPageKey(target) === recruitPageKey)?.title;
  const designReturnTitle = flowTargets.find(target => recruitmentPageKey(target) === designReturnRecruitmentKey)?.title;
  function recruitmentPageKey(target: FlowTarget) {
    return (target.kind === "course" ? "product" : target.kind === "lesson" ? "lesson" : "event") + ":" + target.id;
  }
  function selectRecruitmentPage(key: string | null) {
    setRecruitPageKey(key);
    window.scrollTo(0, 0);
  }
  function openFlowDesign(target:FlowTarget){
    if(target.kind==="membership"){go("services");return;}
    setDesignReturnRecruitmentKey(recruitmentPageKey(target));
    go("classes");
    if(target.kind==="lesson"){
      setDesignStage("staff");setEditLessons("menus");setLessonMenuId(target.id);return;
    }
    setDesignStage("services");
    if(target.kind==="course")pickDesign("course",target.id);
    else setEventDesign({kind:target.kind,id:target.id});
  }
  function openLegacyFlow(target:FlowTarget,step:FlowStep){
    if(target.kind==="membership"){go("admission");setFlowFocus(step==="terms"?"agreement":step==="briefing"?"blueprint":"recruitment");return;}
    if(target.kind==="lesson"){openFlowDesign(target);return;}
    setRecruitService({kind:target.kind,id:target.id});setLegacyRecruit(true);
  }
  async function saveRecruitmentFlows(flows:Record<string,FlowDraft>){
    if(!business||!details)throw new Error("事業設定を読み込めません。");
    const persisted:Record<string,FlowDraft>={};
    for(const [key,value] of Object.entries(flows)){
      const next={...value,config:value.config?{...value.config}:undefined};
      const product=key.startsWith("course:")?products.find(item=>item.id===key.slice("course:".length)):undefined;
      if(product){
        if(product.design.applicationRoute!==undefined)delete (next as Partial<FlowDraft>).route;
        if(product.design.reviewPolicy!==undefined)delete (next as Partial<FlowDraft>).confirmation;
        if(product.design.testPolicy!==undefined)delete (next as Partial<FlowDraft>).test;
        if(product.design.termsRequired!==undefined){delete (next as Partial<FlowDraft>).terms; if(next.config)delete next.config.terms;}
        if(product.design.paymentMethods!==undefined){delete (next as Partial<FlowDraft>).payment;if(next.config?.payment)delete next.config.payment.method;}
      }
      persisted[key]=next;
    }
    const encoded=JSON.stringify(persisted);
    const wizard={...details.draft.wizard,classRecruitmentFlows:encoded};
    if(JSON.stringify(wizard).length>19000)throw new Error("募集フローの設定量が上限を超えました。");
    const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{
      action:"saveWizard",revision:details.draft.revision,wizard,
    });
    setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
  }
  const businessPageEntry=<div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-white p-2">
    <div className="min-w-0 flex-1"><h3 className="font-semibold">事業紹介ページ</h3><p className="text-sm text-neutral-600">紹介文とサービス一覧を確認できます。各サービスの募集手順・申込画面・動作確認は、同じ募集設計のフロー図から編集します。</p></div>
    <button type="button" className="min-h-11 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-medium" onClick={()=>go("homepage")}>事業紹介ページを開く</button>
  </div>;
  function go(next:Tab){
    setRecruitPageKey(null);
    if(next!=="classes")setDesignReturnRecruitmentKey(null);
    initialTabLoaded.current=true;
    if(next==="improve")next="homepage";
    resetDesign();setShowCreateBusiness(false);setRecruitService(null);setLegacyRecruit(false);setSettingsFocus(null);
    if(next==="classes")setSelected({kind:"business",id:business});
    setTab(next);
    window.scrollTo(0,0);
  }
  function returnToRecruitmentDesign(){
    if(!designReturnRecruitmentKey)return;
    const key=designReturnRecruitmentKey;
    leaveDesign(()=>{
      setFocusRecruitmentTargetKey(key);
      setDesignReturnRecruitmentKey(null);
      go("services");
    });
  }
  async function confirmSurcharge(memberId:string,classId:string,day:string){
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{await classRequest("",{action:"confirmSurcharge",memberId,classId,day});setNotice("差額の入金を記録しました。");refresh();}
    catch(cause){setError(cause instanceof Error?cause.message:"入金を記録できませんでした。");}
    finally{setBusy(false);}
  }

  return <main onChangeCapture={event=>{
    if(editingDesign&&tab==="classes"&&event.target instanceof HTMLElement&&event.target.closest("form"))setDesignDirty(true);
  }} className="min-h-screen bg-neutral-100 px-4 py-6 text-neutral-950 sm:px-6">
    <dialog ref={exitDialog} onClose={()=>setPendingDesignExit(null)}
      className="m-auto w-[min(90vw,28rem)] rounded-xl p-5 backdrop:bg-black/30" aria-labelledby="unsaved-design-title">
      <h2 id="unsaved-design-title" className="text-lg font-bold">保存していない変更があります</h2>
      <p className="my-3 text-sm">このまま移動すると、保存していない入力は失われます。</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} autoFocus onClick={()=>exitDialog.current?.close()}>編集を続ける</button>
        <button type="button" className={button} onClick={()=>{
          const action=pendingDesignExit;
          exitDialog.current?.close();
          setDesignDirty(false);
          action?.();
        }}>保存せずに移動</button>
      </div>
    </dialog>

    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/my/studio" onClick={event=>{
          if(designDirty){event.preventDefault();leaveDesign(()=>window.location.assign("/my/studio"));}
        }} className="inline-flex min-h-11 items-center text-base font-medium text-neutral-700">← STUDIO</Link>
        {business&&tab==="home"&&<button type="button" className={button} disabled={busy||pageBusy} onClick={()=>selectBusiness("")}>事業一覧へ</button>}
      </header>
      {process.env.NEXT_PUBLIC_VERCEL_ENV==="preview"&&<p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-base text-amber-900">開発プレビュー：開発用データを使います。ここで作るテスト用事業や申込は本番に反映されません。クラス運営の案内メールは送信されません。</p>}
      {error&&!requiresStudioSetup&&<div className="grid gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
        <p role="alert">{error}</p>
        {business&&error.includes("追加クラス枠をご契約ください")&&<button type="button" className={button+" w-fit"} onClick={()=>leaveDesign(()=>{go("settings");setSettingsFocus("contract");})}>CLASSの利用契約を開く</button>}
      </div>}
      {notice&&<p role="status" className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">{notice}</p>}
      {requiresStudioSetup&&<section className={panel+" grid gap-3"}>
        <h1 className="text-2xl font-bold">クラス設計を始める準備</h1>
        <p className="text-base leading-7 text-neutral-700">アカウント登録だけでは、まだ作品制作・クラス運営のSTUDIOは開始されていません。STUDIOを無料で開始すると、事業名だけでなく、クラスの内容・日時・場所・料金を順に登録できます。</p>
        <StudioCreateEntry />
      </section>}
      {!business&&!requiresStudioSetup?<section className={panel+" space-y-4"}>
        <h1 className="text-2xl font-bold">運営する事業</h1>
        <p className="text-base text-neutral-600">既存の事業を選ぶか、新しい事業を作って始めます。</p>
        {businesses.map(item=><div key={item.id} className="flex items-stretch rounded-xl border border-neutral-200 bg-white">
          <button type="button" disabled={busy} onClick={()=>selectBusiness(item.id)}
            className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-l-xl px-4 text-left text-lg font-semibold hover:bg-sky-50">
            <span className="flex-1 break-words">{item.name}</span><span aria-hidden="true">›</span>
          </button>
          <button type="button" disabled={busy} aria-label={item.name+"を事業一覧から削除"}
            onClick={()=>void archiveBusiness(item.id,item.name)}
            className="min-h-14 shrink-0 rounded-r-xl border-l border-neutral-200 px-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50">削除</button>
        </div>)}
        {!businesses.length&&!loading&&!error&&<p className="text-base text-neutral-600">まだ事業がありません。最初の事業を作りましょう。</p>}
        {loading&&<p role="status">事業一覧を読み込んでいます…</p>}
        <button className={primary+" w-full"} type="button" disabled={busy||loading} onClick={()=>setShowCreateBusiness(v=>!v)}>{showCreateBusiness?"閉じる":"＋ 新しい事業を作る"}</button>
        {showCreateBusiness&&<form onSubmit={e=>void createBusiness(e)} className="grid gap-3 rounded-xl bg-neutral-50 p-4 sm:grid-cols-3">
          <label className="grid gap-1 text-sm">事業名
            <input className={field} required maxLength={120} value={schoolName} onChange={e=>setSchoolName(e.target.value)} placeholder="例：〇〇英語教室"/>
          </label>
          <label className="grid gap-1 text-sm">事業の種類
            <select className={field} value={businessKind} onChange={e=>setBusinessKind(e.target.value as Business["business_type"])}>
              <option value="school">教室・スクール</option><option value="studio">スタジオ・サークル</option><option value="other">その他</option>
            </select>
          </label>
          <button className={primary+" self-end"} disabled={busy}>事業を保存</button>
        </form>}

      </section>:<section className={panel+" flex min-h-16 items-center gap-3"}>
        {tab!=="home"&&<button type="button" className={button} disabled={busy||pageBusy} onClick={()=>leaveDesign(()=>go("home"))}>‹ 事業ホーム</button>}
        <h1 className="flex-1 break-words text-center text-xl font-bold">{school?.name??businesses.find(item=>item.id===business)?.name??"事業を確認中…"}</h1>
        <span aria-hidden="true" className="w-16"/>
      </section>}
      {business&&tab==="home"&&<ClassWorkspaceHome disabled={!school||loading} onNavigate={next=>go(next==="settings"?"classes":next)} labels={serviceLabels}/>}
      {tab!=="home"&&school&&<>
        <nav aria-label="CLASS 共通ナビゲーション" className="grid grid-cols-4 gap-1 rounded-xl border border-neutral-200 bg-white p-1 sm:gap-2 sm:p-2">
          {([["classes","設計"],["homepage","募集"],["operation","運営"],["accounting","会計"]] as const).map(([id,label])=>
            <button key={id} type="button" aria-current={area===label?"page":undefined} disabled={busy||pageBusy} onClick={()=>{if(area!==label||tab==="settings")leaveDesign(()=>go(id==="homepage"?"services":id));}}
              className={"min-h-11 rounded-lg px-1 py-2 text-base font-semibold transition-colors disabled:opacity-50 "+(area===label?"bg-sky-800 text-white":"text-neutral-700 hover:bg-sky-50")}>{label}</button>)}
        </nav>
        {(tab==="classes"||tab==="settings")&&<nav aria-label="現在の場所" className="text-sm text-neutral-700">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {tab==="classes"&&designReturnRecruitmentKey&&<li><button type="button" className="min-h-9 font-semibold text-sky-800 hover:underline" disabled={busy||pageBusy} onClick={returnToRecruitmentDesign}>‹ 募集設計に戻る{designReturnTitle?" · "+designReturnTitle:""}</button></li>}
            <li>{tab==="classes"&&!designStage&&!editingDesign ? <span aria-current="page">設計</span> :
              <button type="button" className="min-h-9 text-sky-800 hover:underline" disabled={busy||pageBusy}
                onClick={()=>leaveDesign(()=>navigateDesignPath(null))}>設計</button>}</li>
            {tab==="settings" ? <>
              <li aria-hidden="true">›</li>
              <li><button type="button" className="min-h-9 text-sky-800 hover:underline" disabled={busy||pageBusy}
                onClick={()=>navigateDesignPath("settings")}>設定</button></li>
              {settingsLabel&&<><li aria-hidden="true">›</li><li aria-current="page">{settingsLabel}</li></>}
            </> : (designStageLabel||editingDesign)&&<>
              <li aria-hidden="true">›</li>
              {designStage==="staff"&&<><li><button type="button" className="min-h-9 text-sky-800 hover:underline" disabled={busy||pageBusy}
                onClick={()=>navigateDesignPath("settings")}>設定</button></li><li aria-hidden="true">›</li></>}
              <li>{(designStage==="services"||editingDesign)&&breadcrumbServiceLabel ?
                <button type="button" className="min-h-9 text-sky-800 hover:underline" disabled={busy||pageBusy}
                  onClick={()=>leaveDesign(()=>navigateDesignPath("services"))}>サービス設計</button> :
                <span aria-current="page">{designStageLabel??"サービス設計"}</span>}</li>
              {(designStage==="services"||editingDesign)&&breadcrumbServiceLabel&&<>
                <li aria-hidden="true">›</li><li aria-current={scheduleDesignPath.length ? undefined : "page"}>{breadcrumbServiceLabel}</li>
                {scheduleDesignPath.map((name, index) => <li key={index} className="flex items-center gap-2"
                  aria-current={index === scheduleDesignPath.length - 1 ? "page" : undefined}>
                  <span aria-hidden="true">›</span>{name}
                </li>)}
              </>}
            </>}
          </ol>
        </nav>}
        {(tab==="homepage"||tab==="admission"||tab==="services"&&legacyRecruit)&&
          <nav aria-label="現在の場所" className="text-sm text-neutral-700">
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <li><button type="button" className="min-h-9 text-sky-800 hover:underline" onClick={()=>go("services")}>募集</button></li>
              <li aria-hidden="true">›</li>
              {tab === "homepage" && recruitPageKey ? <>
                <li><button type="button" className="min-h-9 text-sky-800 hover:underline"
                  onClick={() => selectRecruitmentPage(null)}>事業紹介ページ</button></li>
                <li aria-hidden="true">›</li><li aria-current="page">{recruitmentPageTitle ?? "サービスの募集ページ"}</li>
              </> : <li aria-current="page">{tab==="homepage"?"事業紹介ページ":tab==="admission"?"既存の受付設定":
                flowTargets.find(target=>target.kind===recruitService?.kind&&target.id===recruitService?.id)?.title??"個別サービスの募集設定"}</li>}
            </ol>
          </nav>}
      </>}
      {school&&tab==="classes"&&<>
        {!editingDesign?<><section className="space-y-4 rounded-2xl border border-sky-100 bg-sky-50/70 p-4 sm:p-5" aria-label="事業の構成図">
          {!designStage&&<nav className="flex flex-wrap gap-2" aria-label="設計メニュー">
            {([["settings","設定"],["services","サービス設計"],["calendar","カレンダー"]] as const).map(([id,label])=>
              <button key={id} type="button"
                className={button+(id==="services"&&!classSettingsComplete?" cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-400":"")}
                disabled={busy||(id==="services"&&!classSettingsComplete)} onClick={()=>setDesignStage(id)}>{label}</button>)}
          </nav>}
          {!classSettingsComplete&&<p className="text-sm text-neutral-700">設定を完了すると「サービス設計」が有効になります。</p>}
          {designStage==="settings"&&<section className={panel+" grid gap-3"}>
            <h2 className="text-lg font-bold">事業設定</h2>
          <p className="text-sm text-neutral-700">サービス設計の前に、事業の呼び方と担当者・施設を整えます。</p>
          <div className="grid grid-cols-2 gap-2">{settingEntries.filter(([id])=>id==="business"||id==="names").map(([id,title])=><button key={id} type="button" className="flex min-h-12 items-center justify-between gap-1 rounded-lg border border-neutral-200 px-3 py-2 text-left text-base font-medium" onClick={()=>{go("settings");setSettingsFocus(id);}}><span>{title}</span><span aria-hidden="true">›</span></button>)}
            <button type="button" className="flex min-h-12 items-center justify-between gap-1 rounded-lg border border-neutral-200 px-3 py-2 text-left text-base font-medium" onClick={()=>{setEditLessons(null);setDesignStage("staff");}}><span>スタッフ・施設の準備</span><span aria-hidden="true">›</span></button>
            {settingEntries.filter(([id])=>id==="contract"||id==="payment").map(([id,title])=><button key={id} type="button" className="flex min-h-12 items-center justify-between gap-1 rounded-lg border border-neutral-200 px-3 py-2 text-left text-base font-medium" onClick={()=>{go("settings");setSettingsFocus(id);}}><span>{title}</span><span aria-hidden="true">›</span></button>)}
          </div>
          {details&&<DesignCalendarSettings key={business} initial={calendarHours} initialTab={details.draft.wizard.classStartTab} save={async (hours,startTab)=>{
            const wizard={...details.draft.wizard,calendarHours:JSON.stringify(hours),classStartTab:startTab};
            const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{action:"saveWizard",revision:details.draft.revision,wizard});
            setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
          }}/>}

          <div className="grid gap-2 border-t pt-3">
            <p className="text-sm text-neutral-700">呼び方・提供パターン・人や手続きの名称を保存し、スタッフ・施設などを確認してから完了してください。</p>
            <button type="button" className={primary+" w-fit"} disabled={busy||!details||!labelsLoaded||details.draft.wizard.classLabelsConfirmed!==true||classSettingsComplete}
              onClick={()=>void completeClassSettings()}>
              {classSettingsComplete?"設定完了済み":"設定を完了してサービス設計を有効にする"}
            </button>
          </div>
          </section>}
          {designStage==="calendar"&&<>
          <section className="grid gap-3 rounded-lg border border-neutral-200 bg-white p-3"><h2 className="font-semibold">事業のカレンダー・タイムテーブル</h2>
            <div className="mt-3 grid gap-3">
            <div className="grid grid-cols-2 gap-2"><label className="grid min-w-0 gap-1 text-sm">担当者
              <select className={field} value={calendarStaff} onChange={e=>setCalendarStaff(e.target.value)}>
                <option value="">事業全体</option>
                {designStaff.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm">施設
              <select className={field} value={calendarFacility} onChange={e=>setCalendarFacility(e.target.value)}>
                <option value="">すべての施設</option>
                {facilities.map(name=><option key={name}>{name}</option>)}
              </select>
            </label>
            </div>
            <ClassDesignMonth hours={calendarHours} key={calendarStaff+":"+calendarFacility} facilityFilter={calendarFacility} lessonDesign={details?.draft.wizard.personalLessonDesign} staffFilter={calendarStaff}
              classes={slots.filter(slot=>!calendarStaff||slot.schedule_rules?.staffId===calendarStaff)}
              events={[...designWorkshops,...designEvents].filter(event=>event.status!=="closed"&&(!calendarStaff||event.class_event.staffId===calendarStaff))}
              onOpenEvent={event=>{resetDesign();setEventDesign({kind:event.class_event.sessions?"workshop":"event",id:event.id});}}
              onOpenClass={id=>pickDesign("class",id)}/>
            </div>
          </section>

          </>}
          {designStage==="staff"&&details&&<FacilitySetup key={business} facilities={facilities} hours={calendarHours} facilityHours={facilityHours} busy={busy} save={async (names,openingHours)=>{
            const wizard={...details.draft.wizard,facilities:JSON.stringify(names),facilityHours:JSON.stringify(openingHours),classSettingsComplete:false};
            setBusy(true);setError("");setNotice("");
            try{
              const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{
                action:"saveWizard",revision:details.draft.revision,wizard,
              });
              setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
              setNotice("施設を保存しました。");return true;
            }catch(cause){setError(cause instanceof Error?cause.message:"施設を保存できませんでした。");return false;}
            finally{setBusy(false);}
          }}/>}
        {designStage==="staff"&&details&&<PersonalLessonDesign menuId={editLessons==="menus"?lessonMenuId:undefined} hours={calendarHours} facilities={facilities} facilityHours={facilityHours}
          key={business+":"+(editLessons??"staff")+":"+(editLessons==="menus"?lessonMenuId:"")} step={editLessons??"staff"} initial={details.draft.wizard.personalLessonDesign} occupied={classWeeklyBlocks(slots)}
          save={async design=>{
            const wizard={...details.draft.wizard,personalLessonDesign:JSON.stringify(design),classSettingsComplete:false};
            if(JSON.stringify(wizard).length>20000)throw new Error("事業の設計データの保存上限を超えました。");
            const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{
              action:"saveWizard",revision:details.draft.revision,wizard,
            });
            setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
            if(editLessons==="menus"){backDesign();setNotice("個人レッスンのメニューを保存しました。");}
          }}/>}
          {designStage==="services"&&<>
          <nav className="flex flex-wrap gap-2" aria-label="サービス設計の表示">
            {([["overview","サービス一覧"],...categoryLabels.filter(([id])=>!hiddenCategories.includes(id))] as const).map(([id,label])=>
              <button key={id} type="button" className={serviceView===id?primary:button}
                aria-pressed={serviceView===id} onClick={()=>setServiceView(id)}>{label}</button>)}
          </nav>
          {serviceView==="overview"&&

          <fieldset className="flex flex-wrap gap-x-5 gap-y-2" disabled={busy||!details}>
            <legend className="mb-2 text-sm font-semibold">提供するサービス</legend>
            {categoryLabels.map(([kind,label])=><label key={kind} className="inline-flex items-center gap-2">
              <input type="checkbox" checked={!hiddenCategories.includes(kind)} onChange={()=>void toggleCategory(kind)}/> {label}
            </label>)}
          </fieldset>}
          <section className="grid gap-2 rounded-lg border border-sky-100 bg-white p-4" aria-label="サービスの概要">
            <h2 className="font-bold">サービス一覧</h2>
            {categoryLabels.filter(([id])=>serviceView==="overview"||serviceView===id).map(([id,label])=>{
              const items=id==="workshop"?activeWorkshops:activeEvents;
              const summary=id==="lesson"?`メニュー ${activeLessonMenus.length}件`:
                id==="course"?`コース ${activeProducts.length}件・開催枠 ${slots.length}件`:
                designLoading?"読み込み中":designError?"件数を取得できませんでした":
                `下書き ${items.filter(item=>item.status==="draft").length}件・公開中 ${items.filter(item=>item.status==="open").length}件・受付終了 ${items.filter(item=>item.status==="closed").length}件`;
              return <p key={id} className="text-sm"><strong>{label}</strong> · {hiddenCategories.includes(id)?"提供対象外 · ":""}{summary}</p>;
            })}
          </section>
          {serviceView==="overview"&&<p className="text-sm text-neutral-600">「提供終了」はサービスを設計一覧と募集導線から外します。保存済みのクラス・申込履歴・導線は削除されず、後から再表示できます。公開中の受付は別途終了してください。</p>}
          {serviceView==="overview"&&<section className="grid gap-2" aria-label="登録中のサービス">
            <h3 className="font-semibold">登録中のサービス · 編集や提供終了はこちらから行えます</h3>
            {[
              ...activeLessonMenus.map(item=>({kind:"lesson" as const,id:item.id,title:item.name.trim()||"無題の個人レッスン",type:patternLabels.appointment,status:"提供中"})),
              ...activeProducts.map(item=>({kind:"course" as const,id:item.id,title:item.name,type:patternLabels.recurring,status:"提供中"})),
              ...activeWorkshops.map(item=>({kind:"workshop" as const,id:item.id,title:item.title,type:patternLabels.fixedSeries,status:item.status==="draft"?"下書き":item.status==="open"?"公開中":"受付終了"})),
              ...activeEvents.map(item=>({kind:"event" as const,id:item.id,title:item.title,type:patternLabels.single,status:item.status==="draft"?"下書き":item.status==="open"?"公開中":"受付終了"})),
            ].map(item=><div key={item.kind+":"+item.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 bg-white p-3">
              <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={()=>openServiceEntry(item.kind,item.id)}>
                <span className="block text-xs text-neutral-600">{item.type} · {item.status}</span><strong>{item.title}</strong><span className="ml-2 text-sm text-sky-800">編集する ›</span>
              </button>
              <button type="button" className={button+" text-amber-900"} disabled={busy} onClick={()=>void archiveService(item.kind,item.id,item.title,true)}>提供終了</button>
            </div>)}
            {!activeLessonMenus.length&&!activeProducts.length&&!activeWorkshops.length&&!activeEvents.length&&<p className="rounded-lg border border-dashed p-3 text-sm text-neutral-600">登録中のサービスはありません。上の提供パターンを選び、サービスを作成してください。</p>}
          </section>}
           {serviceView==="overview"&&archivedServiceEntries.length>0&&<details className="rounded-lg border border-amber-200 bg-amber-50 p-3">
             <summary className="min-h-11 cursor-pointer py-2 font-semibold">提供終了したサービス（再表示できます） · {archivedServiceEntries.length}件</summary>
             <div className="grid gap-2 pt-2">
               <p className="text-sm text-neutral-700">開催クラス・申込履歴・保存済みの導線は残しています。公開中の受付を止める操作は別に必要です。</p>
               {archivedServiceEntries.map(item=><div key={item.kind+":"+item.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-white p-2">
                 <span className="min-w-0 flex-1 font-medium">{item.title}</span>
                 <button type="button" className={button} disabled={busy} onClick={()=>void archiveService(item.kind,item.id,item.title,false)}>再表示</button>
               </div>)}
             </div>
           </details>}
           {serviceView==="lesson"&&(!hiddenCategories.includes("lesson")||activeLessonMenus.length>0)&&<div className="grid gap-2 border-t border-sky-200 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-sky-950">{patternLabels.appointment}</h3>
              <button type="button" className={addButton} disabled={!details||lessonDesign.menus.length>=30}
                onClick={()=>{resetDesign();setLessonMenuId("new");setEditLessons("menus");}}>＋作る</button>
            </div>
            {activeLessonMenus.length===0&&<p className="text-sm text-neutral-600">提供中のメニューはありません。</p>}
            {activeLessonMenus.map(menu=>{
              const assigned=designStaff.filter(person=>person.menuIds.includes(menu.id));
              return <div key={menu.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 bg-white p-2">
                <button type="button" className={button+" grid min-w-0 flex-1 gap-1 border-0 text-left"}
                  onClick={()=>{resetDesign();setLessonMenuId(menu.id);setEditLessons("menus");}}>
                  <strong>{menu.name.trim()||"無題の個人レッスン"}</strong>
                  <span className="text-sm text-neutral-600">
                    担当：{assigned.map(person=>person.name).join("、")||"予約時に選択"} ／ 場所：{menu.facility||"指定なし"} ／
                    時間：{menu.times.length ? "メニューの指定時間" : menu.facility ? "施設の営業時間内" : "担当者の勤務時間内"}
                  </span>
                </button>
                <button type="button" className={button+" text-amber-900"} disabled={busy}
                  onClick={()=>void archiveService("lesson",menu.id,menu.name.trim()||"無題の個人レッスン",true)}>提供終了</button>
              </div>;
            })}
          </div>}
          {serviceView==="course"&&(!hiddenCategories.includes("course")||products.length>0||slots.length>0)&&<div className="space-y-3 border-t border-sky-200 pt-3">
            <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-bold text-sky-950">{patternLabels.recurring}</h3><button type="button" className={addButton} aria-label={serviceLabels.course+"を作る"} onClick={()=>{resetDesign();setNewCourse(true);}}>＋作る</button></div>
            {!activeProducts.length&&<p className="text-base text-neutral-600">提供中の{serviceLabels.course}はありません。</p>}
            {activeProducts.map(product=>{
              const listed=slots.filter(slot=>slot.product_id===product.id).sort(compareClassWeeklySchedule);
              return <div key={product.id} className="ml-2 space-y-1 border-l-2 border-sky-200 pl-3">
                <div className="flex flex-wrap items-center justify-between gap-1"><button type="button" onClick={()=>pickDesign("course",product.id)} className="min-h-11 flex-1 text-left text-base font-bold text-sky-950 hover:underline">□ {product.name} <span className="font-normal text-neutral-600">({listed.length}{serviceLabels.class})</span></button><button type="button" className={addButton} onClick={()=>addClassToCourse(product.id)}>＋ {serviceLabels.class}追加</button><button type="button" className={button+" text-amber-900"} disabled={busy} onClick={()=>void archiveService("course",product.id,product.name,true)}>提供終了</button></div>
                <div className="grid gap-1 pl-3">
                  {listed.map(slot=><button type="button" key={slot.id} aria-pressed={!eventDesign&&selected?.kind==="class"&&selected.id===slot.id} onClick={()=>pickDesign("class",slot.id)} className="min-h-11 rounded-lg border border-sky-100 bg-white px-3 py-2 text-left text-base hover:border-sky-700">× {slot.name} · {slot.starts_at.slice(0,5)}</button>)}
                  {!listed.length&&<p className="py-1 text-base text-neutral-600">開催枠は未登録です。</p>}
                </div>
              </div>;
            })}
            {slots.filter(slot=>!slot.product_id).length>0&&<div className="grid gap-1"><p className="text-base text-amber-900">未分類の開催枠（既存データ）</p>{slots.filter(slot=>!slot.product_id).map(slot=><button key={slot.id} className={button+" text-left"} onClick={()=>pickDesign("class",slot.id)}>{slot.name}</button>)}</div>}
          </div>}
          {([["workshop",patternLabels.fixedSeries,activeWorkshops],["event",patternLabels.single,activeEvents]] as const).filter(([kind,,items])=>serviceView===kind&&(!hiddenCategories.includes(kind)||items.length>0)).map(([kind,title,items])=><div key={kind} className="space-y-2 border-t border-sky-200 pt-3">
            <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-bold text-sky-950">{title}</h3><button type="button" className={addButton} disabled={!canDesignEvents||designLoading} aria-label={title+"を作る"} onClick={()=>{resetDesign();setEventDesign({kind});}}>＋作る</button></div>
            {kind==="workshop"&&<p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">決められた日程で全回を実施する講習です。回数券を販売し、参加者が好きな日に予約する仕組みではありません。</p>}
            {designLoading?<p className="text-base text-neutral-600">読み込み中…</p>:designError?<p className="text-base text-red-800">{designError}</p>:!items.filter(item=>item.status!=="closed").length?<p className="text-base text-neutral-600">現在の{title}はありません。</p>:null}
            {items.filter(item=>item.status!=="closed").map(item=><div key={item.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-100 bg-white p-2">
              <button type="button" onClick={()=>{resetDesign();setEventDesign({kind,id:item.id});}} className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2 text-left text-base">
                <span className="flex-1 font-medium">{item.title}{kind==="workshop"&&item.class_event.sessions?"（全"+item.class_event.sessions.length+"回）":""}</span><span className="text-neutral-600">{item.status==="draft"?"下書き":"公開中"}</span>
              </button>
              <button type="button" className={button+" text-amber-900"} disabled={busy} onClick={()=>void archiveService(kind,item.id,item.title,true)}>提供終了</button>
            </div>)}
            {items.some(item=>item.status==="closed")&&<details><summary className="min-h-11 cursor-pointer py-2 text-base">受付終了の{title}を見る</summary>{items.filter(item=>item.status==="closed").map(item=><div key={item.id} className="flex flex-wrap items-center gap-2"><button type="button" className={button+" mb-1 flex-1 text-left"} onClick={()=>{resetDesign();setEventDesign({kind,id:item.id});}}>{item.title} · {classEventDate(item.class_event.startsAt)}</button><button type="button" className={button+" text-amber-900"} disabled={busy} onClick={()=>void archiveService(kind,item.id,item.title,true)}>提供終了</button></div>)}</details>}
          </div>)}
          </>}
        </section>
        {!designStage&&<div className="space-y-1">
          <h2 className="text-lg font-bold">設計を始める</h2>
          <p className="text-sm leading-relaxed text-neutral-700">レッスンや講習会、イベントの内容、担当者、日時、会場を決める画面です。決まっているところから始められます。事業やカレンダーの基本設定は、必要に応じて「設定」で確認できます。</p>
        </div>}
        {designStage==="services"&&model.kinds.some(k=>k!=="course")&&!canDesignEvents&&!designLoading&&!designError&&<p className="text-base text-neutral-600">{serviceLabels.workshop}・{serviceLabels.event}の作成はCLASS Bで利用できます。</p>}
        </>:<div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{designTitle}</h2>
          {referenceKind==="course"&&editLessons!=="staff"&&<button type="button" className={button}
            disabled={busy||pageBusy} onClick={()=>leaveDesign(()=>navigateDesignPath("services","course"))}>‹ 定期クラス一覧に戻る</button>}
        </div>}
        {editingDesign&&editLessons!=="staff"&&<section className={panel+" grid gap-3"} aria-label={referenceTitle+"の概要"}>
          <h3 className="font-bold">{referenceTitle}の概要</h3>
          {referenceKind==="lesson"?<>
            <p className="text-sm">メニュー {lessonDesign.menus.length}件</p>
            {lessonDesign.menus.map(menu=><details key={menu.id} className="rounded border p-2">
              <summary className="cursor-pointer font-medium">{menu.name.trim()||"無題の個人レッスン"}</summary>
              <div className="mt-2 grid gap-1 text-sm">
                {menu.description&&<p className="whitespace-pre-wrap break-words">{menu.description}</p>}
                <p>{menu.prices.map(([minutes,fee])=>minutes+"分 "+money(fee)).join(" ／ ")}</p>
                <p>担当：{designStaff.filter(person=>person.menuIds.includes(menu.id)).map(person=>person.name).join("、")||"予約時に選択"}</p>
                <p>場所：{menu.facility||"指定なし"}</p>
                <p>日時：{menu.times.map(time=>lessonDays[time.weekday]+"曜 "+time.start+"〜"+time.end).join("、")||"通常の提供時間内"}</p>
              </div>
            </details>)}
          </>:referenceKind==="course"?<>
            <p className="text-sm">コース {products.length}件・開催枠 {slots.length}件</p>
            <CourseReference products={products} slots={slots}/>
          </>:<>
            <p className="text-sm">{designLoading?"読み込み中":designError?"登録済みの予定を取得できませんでした":
              `下書き ${referenceEvents.filter(item=>item.status==="draft").length}件・公開中 ${referenceEvents.filter(item=>item.status==="open").length}件・受付終了 ${referenceEvents.filter(item=>item.status==="closed").length}件`}</p>
            {referenceEvents.map(item=><details key={item.id} className="rounded border p-2">
              <summary className="cursor-pointer font-medium">{item.title}</summary>
              <div className="mt-2 grid gap-1 text-sm">
                {item.description&&<p className="whitespace-pre-wrap break-words">{item.description}</p>}
                {(item.class_event.sessions??[item.class_event]).map((session,index)=>
                  <p key={index}>{classEventDate(session.startsAt)} · {session.location}</p>)}
              </div>
            </details>)}
          </>}
        </section>}
        {editLessons&&details&&<PersonalLessonDesign menuId={editLessons==="menus"?lessonMenuId:undefined} hours={calendarHours} facilities={facilities} facilityHours={facilityHours}
          key={business+":"+(editLessons??"staff")+":"+(editLessons==="menus"?lessonMenuId:"")} step={editLessons??"staff"} initial={details.draft.wizard.personalLessonDesign} occupied={classWeeklyBlocks(slots)}
          save={async design=>{
            const wizard={...details.draft.wizard,personalLessonDesign:JSON.stringify(design)};
            if(JSON.stringify(wizard).length>20000)throw new Error("事業の設計データの保存上限を超えました。");
            const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{
              action:"saveWizard",revision:details.draft.revision,wizard,
            });
            setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
            if(editLessons==="menus"){backDesign();setNotice("個人レッスンのメニューを保存しました。");}
          }}/>}
        {chooseCourse&&<section className={panel+" grid gap-2"}><h3 className="text-lg font-bold">どの{serviceLabels.course}に{serviceLabels.class}を追加しますか？</h3>{products.map(product=><button type="button" key={product.id} className={button+" text-left"} onClick={()=>addClassToCourse(product.id)}>{product.name} ›</button>)}</section>}
        {newCourse&&<section className="grid gap-3"><ClassProductPanel onDraftChange={()=>setDesignDirty(true)} labels={serviceLabels} key={business+":new-course"} classes={slots} allowProductSelection={false} onSaved={id=>{backDesign();setNotice("コースを保存しました。構成図のコース名の横からクラスを追加できます。");refresh();}}/></section>}
        {preview&&eventDesign?.kind==="workshop"&&eventDesign.id&&flowTargets.find(t=>t.kind===eventDesign.kind&&t.id===eventDesign.id)&&<ClassServiceQualification key={eventDesign.id} schoolId={business} target={flowTargets.find(t=>t.kind===eventDesign.kind&&t.id===eventDesign.id)!} membership={model.membership}/>}
        {eventDesign&&<ClassEventsPanel schoolId={business} key={business+":"+eventDesign.kind+":"+(eventDesign.id??"new")} labels={serviceLabels} kind={eventDesign.kind} classes={slots} roster={roster} mode="design" requestLeave={leaveDesign} onDraftChange={()=>setDesignDirty(true)} onDesignSaved={()=>setDesignDirty(false)} facilities={facilities} staff={designStaff} initialCreate={!eventDesign.id} initialDate={eventDesign.date} renderDatePicker={(date,select,selectTime,duration,startTime)=><ClassDesignMonth hours={calendarHours} lessonDesign={details?.draft.wizard.personalLessonDesign} onSelectTime={selectTime ? (...args)=>{setDesignDirty(true);selectTime(...args);} : undefined} selectionKind={eventDesign.kind} duration={duration} startTime={startTime}
          classes={slots} events={[...designWorkshops,...designEvents].filter(event=>event.id!==eventDesign.id&&event.status!=="closed")}
          selectedDate={date} onSelectDate={value=>{setDesignDirty(true);select(value);}}/>} initialEventId={eventDesign.id} onChanged={refresh}/>}
      </>}
      {school&&area==="募集"&&tab!=="services"&&<button type="button" className={button} onClick={()=>go("services")}>‹ 募集に戻る</button>}
      {loading&&business&&<p role="status" className="text-sm">教室の情報を確認しています…</p>}

      {school&&tab==="classes"&&editingDesign&&!editLessons&&!newCourse&&!chooseCourse&&!eventDesign&&<section className="space-y-4" aria-label="選択中のサービスの編集">
        {firstActive?<>
          <div className="flex justify-between gap-2 text-xs font-semibold text-sky-800">
            <span>質問 {firstStep+1} / {firstQuestions.length}</span><span>最初の1クラス</span>
          </div>
          <div className="h-1.5 rounded-full bg-neutral-100"><div className="h-full rounded-full bg-sky-700"
            style={{width:(firstStep+1)/firstQuestions.length*100+"%"}}/></div>
          <h3 className="font-bold">{firstQuestions[firstStep][1]}</h3>
          {firstStep===0&&<label className="grid gap-1 text-sm">{serviceLabels.class}の名前
            <input className={field} value={first.name} maxLength={120} placeholder="例：初心者の英語クラス"
              onChange={e=>patchFirst("name",e.target.value)}/></label>}
          {firstStep===1&&<div className="grid max-w-lg gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">繰り返し
              <select className={field} value={first.cadence} onChange={e=>patchFirst("cadence",e.target.value as FirstDraft["cadence"])}>
                <option value="weekly">毎週</option><option value="monthly">毎月（毎月同じ日）</option>
              </select></label>
            <label className="grid gap-1 text-sm">初回開催日
              <input type="date" className={field} value={first.date} onChange={e=>patchFirst("date",e.target.value)}/></label>
            <label className="grid gap-1 text-sm">開始時刻
              <input type="time" className={field} value={first.time} onChange={e=>patchFirst("time",e.target.value)}/></label>
            <label className="grid gap-1 text-sm">授業時間（分）
              <input type="number" min={5} max={480} className={field} value={first.duration} onChange={e=>patchFirst("duration",e.target.value)}/></label>
            <p className="sm:col-span-2 text-xs text-neutral-600">例：初回が水曜なら、毎週水曜に開催。休講や例外日はあとから開催予定で変更できます。</p>
          </div>}
          {firstStep===2&&<div className="grid max-w-lg gap-3">
            <label className="grid gap-1 text-sm">開催方法
              <select className={field} value={first.delivery} onChange={e=>patchFirst("delivery",e.target.value as FirstDraft["delivery"])}>
                <option value="onsite">対面</option><option value="online">オンライン</option><option value="hybrid">対面・オンライン併用</option>
              </select></label>
            {first.delivery!=="online"&&<label className="grid gap-1 text-sm">会場
              <input className={field} value={first.location} maxLength={200} placeholder="例：京都教室A"
                onChange={e=>patchFirst("location",e.target.value)}/></label>}
            {first.delivery!=="onsite"&&<label className="grid gap-1 text-sm">オンライン参加URL（HTTPS）
              <input className={field} type="url" value={first.meetingUrl} placeholder="https://..."
                onChange={e=>patchFirst("meetingUrl",e.target.value)}/></label>}
          </div>}
          {firstStep===3&&<div className="grid max-w-lg gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm sm:col-span-2">費用の決め方
              <select className={field} value={first.feeMode} onChange={e=>patchFirst("feeMode",e.target.value as FirstDraft["feeMode"])}>
                <option value="monthly">月謝制</option><option value="per_visit">1回払い（予約不要の当日参加）</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">{first.feeMode==="monthly"?"月謝（円）":"1回の参加費（円）"}
              <input className={field} inputMode="numeric" type="number" min={0} max={1000000}
                value={first.fee} onChange={e=>patchFirst("fee",e.target.value)}/></label>
            {first.feeMode==="monthly"&&<label className="grid gap-1 text-sm">月の受講回数
              <input className={field} type="number" min={1} max={100} value={first.monthlyVisits}
                onChange={e=>patchFirst("monthlyVisits",e.target.value)}/></label>}
            <p className="text-xs text-neutral-600 sm:col-span-2">どちらも定期開催するクラスです。1回払いは予約不要の当日参加として設定されます。</p>
          </div>}
          {firstStep===4&&<div className="grid max-w-lg gap-3">
            <label className="grid gap-1 text-sm">定員
              <input type="number" className={field} min={1} max={1000} value={first.capacity}
                onChange={e=>patchFirst("capacity",e.target.value)}/></label>
            <label className="grid gap-1 text-sm">受講者
              <select className={field} value={first.audience} onChange={e=>patchFirst("audience",e.target.value as FirstDraft["audience"])}>
                <option value="adult">成人向け</option><option value="minor">未成年向け（保護者の手続きあり）</option>
              </select></label>
          </div>}
          {firstStep===5&&<div className="rounded-xl bg-neutral-50 p-4 text-sm leading-8">
            <p><strong>クラス：</strong>{first.name||"未入力"}</p>
            <p><strong>開催：</strong>{first.cadence==="weekly"?"毎週":"毎月"} ／ {first.date} {first.time}〜（{first.duration}分）</p>
            <p><strong>場所：</strong>{first.delivery==="online"?"オンライン":first.location||"未入力"}</p>
            <p><strong>費用：</strong>{first.feeMode==="monthly"?"月 "+first.monthlyVisits+"回・月謝 ":"1回払い・参加費 "}{money(Number(first.fee))}</p>
            <p><strong>定員：</strong>{first.capacity}人</p>
            <p className="mt-2 text-xs text-neutral-600">保存すると、内部に初期コースも自動作成され、開催予定と料金が紐付きます。</p>
          </div>}
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <button type="button" className={button} onClick={()=>firstStep===0?leaveDesign(backDesign):setFirstStep(x=>x-1)}>
              ← {firstStep===0?"閉じる":"戻る"}</button>
            {firstStep<5?<button className={primary} type="button" onClick={()=>{
              if(firstStep===0&&!first.name.trim()){setError("クラス名を入力してください。");return;}
              if(firstStep===1&&(!first.time||!first.date||Number(first.duration)<5)){setError("日時を入力してください。");return;}
              if(firstStep===2&&((first.delivery!=="online"&&!first.location.trim())||(first.delivery!=="onsite"&&!first.meetingUrl.startsWith("https://")))){setError("場所または参加URLを入力してください。");return;}
              setError("");setFirstStep(x=>x+1);
            }}>次へ →</button>:
              <button type="button" className={primary} disabled={busy} onClick={()=>void createFirstClass()}>
                {busy?"保存中…":"このクラスを作成する"}</button>}
          </div>
        </>:newSlot&&activeProduct&&newSlot.productId===activeProduct.id?<>
          <p className="text-sm text-neutral-600">曜日・時刻・場所を設定して保存します。費用・定員はこのコースの設定を引き継ぎます。</p>
          <ClassSlotSettingsPanel courseName={activeProduct.name} capacity={activeProduct.design.capacity} onDraftChange={()=>setDesignDirty(true)} facilities={facilities} staff={designStaff} renderTimetable={(select,duration,rowId)=>renderClassTimetable(select,duration,classWeeklyBlocks(slots.filter(slot=>slot.id!==rowId)),calendarHours)} key={newSlot.id} startId={newSlot.id} productId={newSlot.productId}
            additionalSlots={[]} slotDefaults={newClassDefaults}
            basicFee={activeProduct.design.walkInFee??activeProduct.design.monthlyFee}
            walkIn={activeProduct.design.walkInFee!=null} busy={busy}
            save={async rows=>{
              const saved=await saveSlotRows(rows);
              if(saved){backDesign();setNotice("クラスを保存しました。");}
              return saved;
            }}/>

        </>:activeProduct&&selected?.kind==="course"?<>
          <div className="flex justify-end"><button type="button" className={addButton} onClick={()=>addClassToCourse(activeProduct.id)}>＋ {serviceLabels.class}追加</button></div>
          <ClassProductPanel onDraftChange={()=>setDesignDirty(true)} labels={serviceLabels} key={selected.id+":"+editorKey} classes={slots} initialProduct={activeProduct.id} legacySettings={courseSettings(activeProduct)}
            allowProductSelection={false} onSaved={()=>{setDesignDirty(false);setNotice("コースを保存しました。");refresh();}}/>

        </>:selected?.kind==="class"&&activeSlot&&activeProduct?<>
          <p className="text-sm text-neutral-600">{classSchedule(activeSlot)} · {activeSlot.location||"オンライン"}</p>
          <ClassSlotSettingsPanel courseName={activeProduct.name} capacity={activeProduct.design.capacity} onDraftChange={()=>setDesignDirty(true)} facilities={facilities} staff={designStaff} renderTimetable={(select,duration,rowId)=>renderClassTimetable(select,duration,classWeeklyBlocks(slots.filter(slot=>slot.id!==rowId)),calendarHours)} key={activeSlot.id+":"+editorKey} item={activeSlot} additionalSlots={childSlots} startId={activeSlot.id}
            productId={activeProduct.id} slotDefaults={activeProduct.design.slotDefaults}
            basicFee={activeProduct.design.monthlyFee} walkIn={activeProduct.design.walkInFee!=null} busy={busy}
            save={async rows=>{const saved=await saveSlotRows(rows);if(saved)setDesignDirty(false);return saved;}}/>
          <details className="rounded-xl border p-3"><summary className="cursor-pointer font-semibold">開催日や休講を確認</summary>
            <div className="mt-3"><ClassCalendarPanel classes={[activeSlot,...childSlots]} selectedClass={activeSlot} onSaved={refresh}/></div></details>
        </>:selected?.kind==="class"&&!activeSlot?<>
          <h3 className="font-bold">このコースに開催枠を追加</h3>
          <p className="text-sm">コースを選択して開催日時・場所を追加します。</p>
          {products.map(product=><button className={button+" mr-2"} key={product.id} onClick={()=>setSelected({kind:"course",id:product.id})}>{product.name}を選ぶ</button>)}
        </>:<><p className="text-base">対象のサービスを確認してください。</p><button type="button" className={button} onClick={backDesign}>構成図に戻る</button>
        </>}
      </section>}

      {school&&tab==="services"&&<section className={panel+" grid gap-3"}>
        {!legacyRecruit?<><ClassRecruitmentFlowWorkspace key={business} schoolId={business} targets={flowTargets} membership={model.membership} preview={preview} initialDraftsJson={typeof details?.draft.wizard.classRecruitmentFlows==="string"?details.draft.wizard.classRecruitmentFlows:""} onSaveDrafts={saveRecruitmentFlows} bookingSettings={bookingSettings} mailPreview={mailPreview} onOpenLegacy={openLegacyFlow} onOpenDesign={openFlowDesign} focusTargetKey={focusRecruitmentTargetKey} onFocusTargetHandled={clearRecruitmentTargetFocus} getPublication={target=>{
          if(target.kind==="course"){
            const ids=new Set(slots.filter(slot=>slot.product_id===target.id).map(slot=>slot.id));
            return (recruitment?.offers??[]).filter(offer=>offer.class_ids.length&&offer.class_ids.every(id=>ids.has(id)))
              .map(offer=>({id:offer.id,title:offer.name,path:offer.enabled?"/class-intake/"+offer.id:undefined,status:offer.enabled?"公開中":"未公開"}));
          }
          if(target.kind==="lesson")return [];
          const event=(target.kind==="event"?designEvents:target.kind==="workshop"?designWorkshops:[]).find(item=>item.id===target.id);
          return event?[{id:event.id,title:event.title,path:event.status==="draft"?undefined:"/class-event/"+event.id,status:event.status==="draft"?"未公開":event.status==="open"?"公開中":"受付終了"}]:[];
        }} overviewHeader={businessPageEntry}/>{designLoading&&<p>サービスを読み込んでいます…</p>}{designError&&<p role="alert">{designError}</p>}</>:<>
        {!recruitService&&businessPageEntry}
        <h2 className="text-xl font-bold">個別サービスの申込導線（設計）</h2>
        <p className="text-base text-neutral-600">サービスを選んで、そのサービスの募集・申込を設定します。事業への入会とは別の入口です。</p>
        {recruitService?<><button type="button" className={button} onClick={()=>{setRecruitService(null);setLegacyRecruit(false);}}>← 募集の構成図に戻る</button>

          {recruitService.kind==="course"&&currentCourse?<ClassCourseRecruitmentPanel key={currentCourse.id} product={currentCourse} classes={slots} recruitment={recruitment} onSaved={refresh} preview={preview} designJson={typeof details?.draft.wizard.classRecruitmentFlows==="string"?details.draft.wizard.classRecruitmentFlows:undefined}/>:recruitService.kind!=="course"?<ClassEventsPanel schoolId={business} key={recruitService.id} classes={slots} roster={roster} labels={serviceLabels} kind={recruitService.kind} mode="recruit" initialEventId={recruitService.id} onBack={()=>{setRecruitService(null);setLegacyRecruit(false);}} onChanged={refresh}/>:<p>サービスが見つかりません。</p>}
        </>:<>
          {designLoading&&<p>サービスを読み込んでいます…</p>}
          {designError&&<p role="alert" className="text-red-800">{designError}</p>}
          {kinds.map(kind=><div key={kind} className="grid gap-2 border-t pt-3">
            <h3 className="text-lg font-bold">{serviceLabels[kind]}{model.primary===kind&&<span className="ml-2 text-sm font-normal text-neutral-600">事業の中心</span>}</h3>
            {services.filter(s=>s.kind===kind).map(s=><button key={s.kind+":"+s.id} type="button" className={button+" flex min-h-14 items-center gap-3 text-left"} onClick={()=>setRecruitService({kind:s.kind,id:s.id})}><span className="flex-1 font-semibold">{s.title}</span><span className="text-sm text-neutral-600">{s.detail}</span><span>›</span></button>)}
            {!services.some(s=>s.kind===kind)&&<p className="text-base text-neutral-600">まだ登録されていません。</p>}
          </div>)}
          <button type="button" className={button} onClick={()=>go("classes")}>サービスを設計する</button>
        </>}
        </>}
      </section>}
      {school&&tab==="admission"&&<section className={panel+" space-y-5"}>
        <div className="space-y-2">
          <button type="button" className={button} onClick={()=>go("services")}>← 個別サービスの申込導線（設計）に戻る</button>
          <h2 className="text-xl font-bold">既存の受付設定（移行前）</h2>
          <p className="rounded-lg bg-amber-50 p-3 text-base">現行の入会エンジンは継続サービスの契約と連動しています。独立した事業会員制度への移行は未実装です。各サービスの設定は「個別サービスの申込」から開いてください。</p>
          <p className="text-sm text-neutral-600">矢印は実際の受付設定をもとに表示します。工程を選ぶと、すぐ下で設定を変更できます。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" aria-label="入会手続きの流れ">
          {flow.map((label,i)=><div key={label} className="flex items-center gap-2">
            <button type="button" onClick={()=>setFlowFocus(flowAction[i])}
              className={"rounded-xl border px-3 py-3 text-sm font-semibold "+(flowFocus===flowAction[i]?"border-sky-800 bg-sky-50":"border-neutral-300 bg-white")}>
              <span className="text-sky-900">{["○","◎","△","※"][i]}</span> {label}
            </button>
            {i<flow.length-1&&<span aria-hidden className="text-xl text-neutral-500">→</span>}
          </div>)}
        </div>
        <div className="border-t pt-4">
          {flowFocus==="recruitment"&&<ClassRecruitmentPanel key={business+":recruit"} view="settings" classes={slots}
            products={audienceProducts} onOpenSettings={()=>setFlowFocus("recruitment")} onSaved={refresh} hidePublication/>}
          {flowFocus==="blueprint"&&<ClassAdmissionBlueprint key={business+":flow"} schoolId={business}
            schoolName={school.name} classProducts={audienceProducts}/>}
          {flowFocus==="agreement"&&<ClassAdmissionsPanel key={business+":agreement"} mode="settings" onSaved={refresh}/>}
          {flowFocus==="admissions"&&<ClassAdmissionsPanel key={business+":admissions"} mode="admissions" onRosterChanged={refresh}/>}
        </div>
      </section>}

      {school&&tab==="homepage"&&<section className={panel+" space-y-5"}>
        <button type="button" className={button} onClick={()=>go("services")}>‹ 募集の構成図に戻る</button>
        <h2 className="text-xl font-bold">事業紹介ページ</h2>
        <p className="break-all text-sm text-neutral-700">公開先URL　{typeof window==="undefined"?"/class-business/"+business:window.location.origin+"/class-business/"+business}</p>
        <ClassBusinessFrontPanel key={business+":front"} schoolId={business} name={school.name} simple selectedServiceKey={recruitPageKey} onSelectService={selectRecruitmentPage}
          bookingSlots={recruitment?.available}
          bookingSettings={bookingSettings}
          mailPreview={mailPreview}
          participationSchedules={Object.fromEntries(flowTargets.map(target =>
            [recruitmentPageKey(target), target.participationSchedule ?? []]))}
          participationGuides={Object.fromEntries(flowTargets.flatMap(target => target.participationGuide
            ? [[recruitmentPageKey(target), target.participationGuide]] : []))}
          flowSteps={Object.fromEntries(flowTargets.filter(target=>target.kind!=="membership").map(target=>{
            const key=recruitmentPageKey(target);
            const saved=savedCourseFlows[target.kind+":"+target.id];
            const draft=parseFlowDraft(typeof saved==="string"?saved:JSON.stringify(saved??null),target);
            return [key,flowOrder(target,draft,false).map(step=>stepLabel(step,target,draft))];
          }))}
          draftServices={flowTargets.filter(target=>target.kind!=="membership").map(target=>({
            id:recruitmentPageKey(target),title:target.title,open:()=>{
              go("services");
            },
          }))}
          onOpenRecruitmentDesign={key=>{
            setFocusRecruitmentTargetKey(key);
            go("services");
          }}
          products={products} onOpenRecruitment={()=>go("services")} onOpenSchedule={()=>go("classes")} onSaved={refresh}/>
        <details className="rounded-xl border p-3">
          <summary className="min-h-11 cursor-pointer py-2 font-bold">写真やレイアウトを編集する</summary>
          <div className="mt-3 grid gap-3">
            {details?.draft.landing_page_id ?
              <Link className={button+" w-fit"} href={"/editor-v2/"+details.draft.landing_page_id+"?classBusiness="+encodeURIComponent(business)}>PAGE編集を開く</Link> :
              details?.pages.length ?
                <button type="button" className={button+" w-fit"} disabled={busy} onClick={()=>void linkExistingPage(details.pages[0].id)}>作成済みの紹介PAGEを読み込む</button> :
                <>
                  <ClassHomePageContent content={starterClassHomeSsot(school.name,business,welcome,services.map(service=>service.title))}/>
                  <button type="button" className={button+" w-fit"} disabled={pageBusy||busy||!details||designLoading} onClick={()=>void createHomePage()}>
                    {pageBusy?"作成中…":"編集用のPAGEを作る"}
                  </button>
                </>}
          </div>
        </details>
        {details&&<details className="rounded-xl border p-3"><summary className="min-h-11 cursor-pointer py-2 font-bold">募集内容を改善する（16項目）</summary><ClassSalesPanel key={business+":business-sales"} schoolId={business} answers={details.draft.sales_answers??[]} revision={details.draft.revision} onSaved={refresh} draftKey={preview?"class-page-sales:"+business+":business":undefined} pageTitle={school.name}/></details>}

        {kinds.includes("course")&&<details className="rounded-xl border p-3">
          <summary className="cursor-pointer font-bold">継続サービスの既存共通受付</summary>
          <div className="mt-3"><ClassRecruitmentPanel key={business+":publish"} view="settings" publicationOnly classes={slots}
            products={audienceProducts} onOpenSettings={()=>setTab("admission")} onSaved={refresh}/></div>
        </details>}
      </section>}

      {school&&tab==="settings"&&<>
        <h2 className="text-xl font-bold">{settingsLabel??"事業設定"}</h2>
        {settingsFocus==="business"?<section className={panel}>
          <form onSubmit={e=>void renameBusiness(e)} className="grid max-w-lg gap-3"><label className="grid gap-1 text-base font-medium">事業名<input className={field} required maxLength={120} value={editingBusinessName} onChange={e=>setEditingBusinessName(e.target.value)}/></label><button className={primary+" w-fit"} disabled={busy||!editingBusinessName.trim()||editingBusinessName.trim()===school.name}>保存</button></form>
          <button type="button" disabled={busy} onClick={()=>void archiveBusiness(school.id,school.name)}
            className={button+" mt-5 border-red-200 text-red-800"}>事業を削除</button>
        </section>:settingsFocus==="names"?(labelsLoaded?<ClassServiceLabelSettings key={business} schoolId={business} labels={serviceLabels} patterns={patternLabels} roles={roleLabels} preview={preview} onSaved={async (labels,patterns,roles)=>{
           setServiceLabels(labels);setPatternLabels(patterns);setRoleLabels(roles);
           if(details){
             const wizard={...details.draft.wizard,classSettingsComplete:false,classLabelsConfirmed:true};
             const saved=await classRequest<{revision:number}>("/onboarding?school="+business,{action:"saveWizard",revision:details.draft.revision,wizard});
             setDetails(current=>current?{...current,draft:{...current.draft,wizard,revision:saved.revision}}:current);
           }
         }}/>:<p>呼び方を読み込めません。再読み込みしてください。</p>):settingsFocus==="contract"?<ClassBCheckoutPanel key={business} initialSchoolId={business} fixedSchool/>:settingsFocus==="payment"?<section className={panel+" grid gap-3"}><p>受講料・参加費の受け取りを設定します。</p><Link href="/my/sales" className={button+" inline-flex items-center"}>販売・決済の設定を開く</Link></section>:<section className={panel+" grid grid-cols-2 gap-2"}>{settingEntries.map(([id,title])=><button key={id} type="button" className={button} onClick={()=>setSettingsFocus(id)}>{title}</button>)}</section>}
      </>}

      {school&&tab==="accounting"&&<section className={panel+" space-y-5"}>
        <h2 className="text-xl font-bold">料金・入金・売上</h2>
        {kinds.includes("course")&&<><section className="space-y-2 rounded-xl border p-4">
          <h3 className="text-lg font-bold">月謝・受講費の設定</h3>
          {products.map(product=><div key={product.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-3">
            <div><p className="font-semibold">{product.name}</p><p className="text-base text-neutral-700">{product.design.walkInFee!=null?"1回 "+money(product.design.walkInFee):"月額 "+money(product.design.monthlyFee)}</p></div>
            <button className={button} onClick={()=>{go("classes");pickDesign("course",product.id);}}>料金設定</button>
          </div>)}
          {!products.length&&<p>{serviceLabels.course}がまだありません。</p>}
        </section>
        <ClassMonthlyAccountingPanel/>
        <section className="space-y-3 rounded-xl border p-4">
          <h3 className="text-lg font-bold">差額の入金確認</h3>
          {management?.surcharges?.map(charge=><div className="flex flex-wrap items-center justify-between gap-3 border-t py-3" key={charge.enrollment_id+charge.class_id+charge.visit_on}>
            <div><p>{roster.find(member=>member.id===charge.enrollment_id)?.name??"受講者"} · {charge.visit_on}</p><p>{slots.find(slot=>slot.id===charge.class_id)?.name??"開催枠"} · {money(charge.surcharge_yen)}</p></div>
            <button type="button" className={primary} disabled={busy} onClick={()=>void confirmSurcharge(charge.enrollment_id,charge.class_id,charge.visit_on)}>入金を確認</button>
          </div>)}
          {!management?.surcharges?.length&&<p className="text-base text-neutral-600">入金待ちの差額はありません。</p>}
          <h3 className="border-t pt-3 text-lg font-bold">最近の差額入金記録</h3>
          {management?.receipts?.map(receipt=><p key={receipt.id}>{roster.find(member=>member.id===receipt.enrollment_id)?.name??"受講者"} · {receipt.visit_on} · {money(receipt.amount_yen)}</p>)}
          {!management?.receipts?.length&&<p className="text-base text-neutral-600">入金記録はありません。</p>}
        </section>
        </>}
        {kinds.some(k=>k!=="course")&&<section className="grid gap-2 rounded-xl border p-4"><h3 className="text-lg font-bold">講習会・イベントの参加費</h3>{services.filter(s=>s.kind!=="course").map(s=>{const e=(s.kind==="workshop"?designWorkshops:designEvents).find(e=>e.id===s.id);return <p key={s.id}>{s.title}：{e?.payment_method==="none"?"無料":money(e?.payment_amount)}（設定額）</p>})}<p className="text-sm text-neutral-600">参加者ごとの入金状況は運営の受付画面で確認します。売上集計ではありません。</p></section>}
        <Link href="/my/sales" className={button+" inline-flex items-center"}>販売・売上管理を開く</Link>
      </section>}
      {school&&(tab==="events"||tab==="workshops")&&<ClassEventsPanel schoolId={business} key={business+":"+tab} classes={slots} roster={roster} labels={serviceLabels} kind={tab==="events"?"event":"workshop"} mode="recruit"/>}

      {school&&tab==="operation"&&<ClassOperationWorkspace key={business} schoolId={business} classes={slots} roster={roster} labels={serviceLabels} preview={preview} initialView={initialOperationView} onAccounting={()=>go("accounting")} onRefresh={refresh}/>}
      <footer className="pb-5 text-xs text-neutral-500">
        CLASSの設定・名簿・受付は既存の正本に保存されます。募集ページの文章はPARARI PAGEです。
        未完成の受付や未公開のPAGEは自動公開しません。
      </footer>
    </div>
  </main>;
}

type LessonPrice = [minutes: number, yen: number];
type LessonMenu = { id: string; name: string; description: string; prices: LessonPrice[]; times: LessonTime[]; facility?: string };
type LessonTime = { id: string; weekday: number; start: string; end: string };
type LessonStaff = { id: string; name: string; email: string; role?: string; menuIds: string[]; times: LessonTime[]; daysOff: string[]; unavailable?: {date:string;start:string;end:string}[] };
type LessonHours = { start: number; end: number };
const defaultLessonHours: LessonHours = { start: 20, end: 44 };
type LessonDesign = { menus: LessonMenu[]; staff: LessonStaff[]; hours?: LessonHours; serviceTimes?: LessonTime[] };
const lessonOwnerId = "owner";
const lessonDurations = Array.from({ length: 16 }, (_, index) => (index + 1) * 30);
const lessonDays = ["日", "月", "火", "水", "木", "金", "土"];

function readLessonDesign(raw: unknown): LessonDesign {
  if (typeof raw === "string") {
    try {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved?.menus)) {
        const menus = saved.menus.map((menu: LessonMenu & { duration?: number; fee?: number }): LessonMenu => ({
          id: menu.id, name: menu.name, description: menu.description ?? "", facility: menu.facility, times: menu.times ?? [], prices: menu.prices ?? [[menu.duration ?? 60, menu.fee ?? 0]],
        }));
        if (Array.isArray(saved.staff) && saved.staff.length) return { menus, hours: saved.hours, serviceTimes: saved.serviceTimes, staff: saved.staff.map((person: LessonStaff) => ({ ...person, email: person.email ?? "" })) };
        return { menus, staff: [{
          id: lessonOwnerId, name: "オーナー", email: "", menuIds: menus.map((menu: LessonMenu) => menu.id),
          times: Array.isArray(saved.times) ? saved.times : [], daysOff: [],
        }] };
      }
    } catch {}
  }
  return { menus: [], staff: [{ id: lessonOwnerId, name: "オーナー", email: "", menuIds: [], times: [], daysOff: [] }] };
}

function PersonalLessonDesign({ initial, occupied, save, step, facilities, hours, facilityHours, menuId, onDraftChange }: {
  onDraftChange?: ()=>void;
  menuId?: string;
  facilityHours: FacilityHours;
  hours: LessonHours;
  facilities: string[];
  initial: unknown;
  occupied: LessonTime[];
  step: "staff"|"menus";
  save: (design: LessonDesign) => Promise<void>;
}) {
  const [newMenuId]=useState(()=>menuId==="new"?crypto.randomUUID():null);
  const [draft, setDraft] = useState(()=>{
    const design=readLessonDesign(initial);
    return newMenuId&&design.menus.length<30 ? {...design,menus:[...design.menus,{
      id:newMenuId,name:"",description:"",facility:"",times:[],prices:[[60,0]] as LessonPrice[],
    }]} : design;
  });
  const lessonSections = [["menu","メニュー"],["staff","担当者"],["facility","実施場所"],["hours","実施日時"]] as const;
  const [lessonSection,setLessonSection]=useState<typeof lessonSections[number][0] | null>(null);
  const [savedStaff,setSavedStaff]=useState(()=>readLessonDesign(initial).staff);
  const [staffId, setStaffId] = useState(lessonOwnerId);
  const [dayOff, setDayOff] = useState("");
  const staff = draft.staff.find(person => person.id === staffId) ?? draft.staff[0];
  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      const email = data.user?.email;
      if (active && email) setDraft(current => ({
        ...current,
        staff: current.staff.map(person => person.id === lessonOwnerId && !person.email ? { ...person, email } : person),
      }));
    });
    return () => { active = false; };
  }, []);

  const timeCount = draft.staff.reduce((count, person) => count + person.times.length, 0);
  const solo = draft.staff.length === 1 && staff.id === lessonOwnerId;

  function updateStaff(patch: Partial<LessonStaff>) {
    change({ ...draft, staff: draft.staff.map(person => person.id === staff.id ? { ...person, ...patch } : person) });
  }

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function change(next: LessonDesign) {
    onDraftChange?.();
    setDraft(next);
    setSaved(false);
    setError("");
  }

  return <form className={step==="staff"?"grid gap-4":panel} noValidate onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const submitter=(event.nativeEvent as SubmitEvent).submitter;
    const scope=submitter?.getAttribute("value")??(step==="staff"?"staff":"menus");
    const emails = draft.staff.map(person => person.email.trim().toLowerCase());
    if (scope==="staff" && (emails.some(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || new Set(emails).size !== emails.length)) {
      setError("スタッフごとに異なるPARARI登録メールアドレスを入力してください。");
      return;
    }
    if (draft.menus.some(menu => menu.times.some(time => !time.start || !time.end || time.start >= time.end) || menu.prices.some(([,fee])=>!Number.isInteger(fee)||fee<0||fee>1000000) || new Set(menu.prices.map(([minutes]) => minutes)).size !== menu.prices.length) ||
        draft.staff.some(person => !person.name.trim() || person.times.some(time => !time.start || !time.end || time.start >= time.end))) {
      setError("スタッフ名と受付時間を確認してください。同じメニューには同じ所要時間を複数登録できません。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const normalizedStaff=draft.staff.map(person=>({
        ...person,name:person.name.trim(),email:person.email.trim().toLowerCase(),
        menuIds:person.menuIds,
      }));
      const shifts=(person:LessonStaff)=>({times:person.times,daysOff:person.daysOff,unavailable:person.unavailable});
      const staffToSave=scope==="staff" ? normalizedStaff.map(person=>{
        const previous=savedStaff.find(item=>item.id===person.id);
        return {...person,...(previous?shifts(previous):{times:[],daysOff:[],unavailable:[]})};
      }) : scope==="shifts" ? savedStaff.map(person=>{
        const edited=draft.staff.find(item=>item.id===person.id);
        return edited?{...person,...shifts(edited),menuIds:edited.menuIds}:person;
      }) : normalizedStaff;
      await save({
        hours: draft.hours,
        serviceTimes: draft.serviceTimes,
        menus: draft.menus.map(menu => ({ ...menu, name: menu.name.trim() })),
        staff: staffToSave,
      });
      setSavedStaff(staffToSave);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "設計を保存できませんでした。");
    } finally {
      setBusy(false);
    }
  }}>
    <fieldset hidden={step!=="menus"} className={step==="menus"?"grid min-w-0 gap-3":"hidden"} disabled={busy}>
      <legend className="text-lg font-bold">個人レッスンの設計</legend>
      {lessonSection==="facility"&&!facilities.length&&<p>施設は「スタッフ・施設の準備」で登録できます。</p>}
      {draft.menus.filter(menu=>menu.id===(newMenuId??menuId)).map(menu => {
        const update = (patch: Partial<LessonMenu>) =>
          change({ ...draft, menus: draft.menus.map(item => item.id === menu.id ? { ...item, ...patch } : item) });
        const nextDuration = lessonDurations.find(minutes => !menu.prices.some(([duration]) => duration === minutes));
        const assigned=draft.staff.filter(person=>person.menuIds.includes(menu.id));
        return <div key={menu.id} className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xl font-bold">{menu.name.trim()||"無題の個人レッスン"}</h3>
            <nav className="flex flex-wrap gap-2" aria-label="個人レッスンの編集項目">
              {lessonSections.map(([id,label])=><button key={id} type="button"
                className={lessonSection===id?primary:button} aria-pressed={lessonSection===id}
                onClick={()=>setLessonSection(current=>current===id?null:id)}>{label}</button>)}
            </nav>
          </div>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="保存前の設定概要">
            {[
              ["メモ",menu.description.trim().replace(/\s+/g," ")||"未入力"],
              ["担当者",assigned.map(person=>person.name).join("、")||"予約時に選択"],
              ["実施場所",menu.facility||"指定なし"],
              ["実施日時",menu.times.length ? [...menu.times].sort((a,b)=>(a.weekday+6)%7-(b.weekday+6)%7||a.start.localeCompare(b.start))
                .map(time=>lessonDays[time.weekday]+"曜 "+(time.start||"—")+"〜"+(time.end||"—")).join("、") :
                menu.facility?"施設の営業時間と担当者の勤務時間内":"担当者の勤務時間内"],
            ].map(([label,value])=><div key={label} className="flex min-w-0 gap-2 rounded-lg bg-neutral-50 p-3 text-sm">
              <dt className="shrink-0 font-semibold">{label}</dt><dd className="min-w-0 truncate" title={value}>{value}</dd>
            </div>)}
          </dl>
          {lessonSection==="menu"&&<>
          <label>メニュー名（任意）<input className={field} maxLength={120} value={menu.name}
            onChange={e => update({ name: e.target.value })}/></label>
          <label>内容のメモ<textarea className={field} rows={3} maxLength={1000} value={menu.description}
            onChange={e => update({ description: e.target.value })}/></label>
          </>}
          {lessonSection==="facility"&&!!facilities.length&&<label>施設<select className={field} value={menu.facility??""} onChange={e=>update({facility:e.target.value})}>
            <option value="">指定なし</option>
            {menu.facility&&!facilities.includes(menu.facility)&&<option>{menu.facility}</option>}
            {facilities.map(name=><option key={name}>{name}</option>)}
          </select></label>}
          {lessonSection==="hours"&&<>
          <LessonAvailability menu={menu} staff={draft.staff} facilityHours={facilityHours} hours={hours}/>
          <LessonWeekCalendar hours={hours} title="このメニューだけ提供時間を絞る" occupied={occupied} durationOptions={menu.prices.map(([minutes])=>minutes)} times={menu.times} limit={40}
            onChange={times => update({ times })}/>
          <p className="text-sm text-neutral-600">必要な場合だけ指定します。空欄なら、施設の営業時間と担当者の通常シフトが重なる時間を使います。</p></>}
          {lessonSection==="menu"&&<>
          {menu.prices.map(([duration, fee], index) => {
            const updatePrice = (price: LessonPrice) =>
              update({ prices: menu.prices.map((item, i) => i === index ? price : item) });
            return <div key={index} className="grid items-end gap-2 sm:grid-cols-3">
              <label>所要時間（分）<select className={field} value={duration}
                onChange={e => updatePrice([Number(e.target.value), fee])}>
                {lessonDurations.map(minutes => <option key={minutes} value={minutes}
                  disabled={minutes !== duration && menu.prices.some(([used]) => used === minutes)}>{minutes}</option>)}
              </select></label>
              <label>1回の料金（円）<input className={field} required type="number" min={0} max={1000000}
                value={Number.isNaN(fee) ? "" : fee} onChange={e => updatePrice([duration, e.target.valueAsNumber])}/></label>
              {menu.prices.length > 1 && <button className={button} type="button"
                onClick={() => update({ prices: menu.prices.filter((_, i) => i !== index) })}>この時間と料金を削除</button>}
            </div>;
          })}
          </>}
          {lessonSection==="staff"&&<fieldset className="grid gap-2">
            <legend className="font-semibold">このメニューを担当するスタッフ</legend>
            <p className="text-sm text-neutral-600">指定しない場合は、予約時に担当者を選ぶ設定です。</p>
            {draft.staff.map(person=><label key={person.id}>
              <input type="checkbox" checked={person.menuIds.includes(menu.id)} onChange={e=>change({
                ...draft,staff:draft.staff.map(item=>item.id===person.id?{
                  ...item,menuIds:e.target.checked?[...item.menuIds,menu.id]:item.menuIds.filter(id=>id!==menu.id),
                }:item),
              })}/> {person.name}
            </label>)}
          </fieldset>}
          {lessonSection==="menu"&&<div className="flex flex-wrap gap-2">
            <button className={button} type="button" disabled={nextDuration === undefined}
              onClick={() => { if (nextDuration !== undefined) update({ prices: [...menu.prices, [nextDuration, 0]] }); }}>＋ 時間と料金を追加</button>
            <button className={button} type="button" onClick={() => change({
              ...draft, menus: draft.menus.filter(item => item.id !== menu.id),
              staff: draft.staff.map(person => ({ ...person, menuIds: person.menuIds.filter(id => id !== menu.id) })),
            })}>メニューを削除</button>
          </div>}
        </div>;
      })}
    </fieldset>
    {step==="staff"&&<details className="rounded-lg border bg-white p-3">
      <summary className="cursor-pointer font-semibold">スタッフ登録</summary>
      <fieldset className="mt-3 grid min-w-0 gap-3" disabled={busy}>
      {draft.staff.map((person, index) => {
        const update = (patch: Partial<LessonStaff>) => change({
          ...draft, staff: draft.staff.map(item => item.id === person.id ? { ...item, ...patch } : item),
        });
        return <div key={person.id} className="grid items-end gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_2fr_auto]">
          <label>役職<input className={field} maxLength={60} value={person.role ?? (person.id === lessonOwnerId ? "オーナー" : "")}
            onChange={e => update({ role: e.target.value })}/></label>
          <label>名前<input className={field} required maxLength={60} placeholder={"スタッフ " + (index + 1)}
            value={person.name} onChange={e => update({ name: e.target.value })}/></label>
          <label>PARARI登録メールアドレス<input className={field} required type="email" maxLength={254}
            value={person.email} onChange={e => update({ email: e.target.value })}/></label>
          {person.id !== lessonOwnerId && <button className={button} type="button" onClick={() => {
            change({ ...draft, staff: draft.staff.filter(item => item.id !== person.id) });
            if (staff.id === person.id) { setStaffId(lessonOwnerId); setDayOff(""); }
          }}>削除</button>}
        </div>;
      })}
      <button className={button+" w-fit"} type="button" disabled={draft.staff.length >= 5} onClick={() => {
        const id = crypto.randomUUID();
        const existing = solo ? [{ ...staff, menuIds: draft.menus.map(menu => menu.id) }] : draft.staff;
        change({ ...draft, staff: [...existing, { id, role: "", name: "", email: "", menuIds: [], times: [], daysOff: [] }] });
        setStaffId(id);
        setDayOff("");
      }}>＋ スタッフを追加（最大5名）</button>
      <button className={primary+" w-fit"} type="submit" value="staff" disabled={busy}>スタッフ登録を保存</button>
      </fieldset></details>}
    {step==="staff"&&<details className="rounded-lg border bg-white p-3">
      <summary className="cursor-pointer font-semibold">シフトカレンダー</summary>
      <fieldset className="mt-3 grid min-w-0 gap-3" disabled={busy}>
      <div className="flex flex-wrap gap-2" aria-label="シフトを編集するスタッフ">
        {draft.staff.map((person, index) => <button key={person.id} className={person.id === staff.id ? primary : button}
          type="button" aria-pressed={person.id === staff.id} onClick={() => { setStaffId(person.id); setDayOff(""); }}>
          {person.name.trim() || "スタッフ " + (index + 1)}
        </button>)}
      </div>
      <LessonWeekCalendar hours={hours} key={staff.id} workShift title="通常の勤務時間を設定する" occupied={occupied} times={staff.times}
        limit={40-timeCount+staff.times.length} onChange={times => updateStaff({ times })}/>
      <fieldset className="grid gap-2">
        <legend className="font-semibold">担当メニュー</legend>
        {solo ? <p>オーナーが全メニューを担当します。</p> : draft.menus.map(menu => <label key={menu.id}>
          <input type="checkbox" checked={staff.menuIds.includes(menu.id)} onChange={e => updateStaff({
            menuIds: e.target.checked ? [...staff.menuIds, menu.id] : staff.menuIds.filter(id => id !== menu.id),
          })}/> {menu.name.trim() || "未入力のメニュー"}
        </label>)}
      </fieldset>
      <details className="rounded-lg border border-neutral-200 bg-white p-3" key={staff.id+":exceptions"}>
        <summary className="cursor-pointer font-semibold">お休みの日時を設定する</summary>
        <div className="mt-3 grid gap-2">
        <p className="text-sm text-neutral-600">日付を選び、時間軸を横にドラッグします。毎週のシフトから、その日の指定時間だけを除きます。</p>
        <ClassDesignMonth hours={hours} classes={[]} events={[]} selectedDate={dayOff}
          onSelectDate={setDayOff} exceptionStaff={staff}
          onSelectTime={(date,start,end)=>{
            const existing=staff.unavailable??[];
            if(!existing.some(item=>item.date===date&&item.start===start&&item.end===end))
              updateStaff({unavailable:[...existing,{date,start,end}]});
          }}/>
        {dayOff && <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{dayOff}{staff.daysOff.includes(dayOff) ? " は終日休み" : ""}</span>
          <button className={button} type="button" onClick={()=>updateStaff({
            daysOff:staff.daysOff.includes(dayOff) ? staff.daysOff.filter(date=>date!==dayOff) :
              [...staff.daysOff,dayOff].sort(),
          })}>{staff.daysOff.includes(dayOff) ? "終日休みを解除" : "この日を終日休みにする"}</button>
        </div>}
        {(staff.unavailable??[]).filter(item=>item.date===dayOff).map(item=>
          <div className="flex items-center gap-3" key={item.date+item.start+item.end}>
            <span>{item.start}〜{item.end} 勤務不可</span>
            <button className={button} type="button" onClick={()=>updateStaff({
              unavailable:staff.unavailable?.filter(value=>value!==item),
            })}>削除</button>
          </div>)}
      <h3 className="font-semibold">登録済みの終日休み</h3>
      {staff.daysOff.map(day => <div key={day} className="flex items-center gap-3">
        <span>{day}</span>
        <button className={button} type="button" onClick={() => updateStaff({ daysOff: staff.daysOff.filter(date => date !== day) })}>削除</button>
      </div>)}
      <div className="flex flex-wrap items-end gap-2">
        <label>休みの日<input className={field} type="date" value={dayOff} onChange={e => setDayOff(e.target.value)}/></label>
        <button className={button} type="button" disabled={!dayOff || staff.daysOff.includes(dayOff)} onClick={() => {
          updateStaff({ daysOff: [...staff.daysOff, dayOff].sort() });
          setDayOff("");
        }}>＋ 休みを追加</button>
      </div></div></details>
      <button className={primary+" w-fit"} type="submit" value="shifts" disabled={busy||!savedStaff.some(item=>item.id===staff.id)}>シフトを保存</button>
      </fieldset></details>}
          {step==="menus"&&lessonSection===null&&<div className="mt-5 space-y-2 rounded-lg bg-sky-50 p-4 text-sm leading-relaxed sm:p-5">
            <p>まず「メニュー」を押して、メニュー名を決めましょう。次に「担当者」「実施場所」「実施日時」を開き、必要な項目を設定します。</p>
            <p className="mt-1 text-neutral-700">空欄のままでも保存できます。名称が空欄なら「無題の個人レッスン」と表示します。</p>
          </div>}
    {step==="menus"&&<div className="mt-5 flex flex-col items-start gap-3 border-t border-neutral-200 pt-5">
      <p className="text-sm leading-relaxed text-neutral-600">設計の下書きを保存できます。生徒向けの予約受付は準備中です。</p>
      <button className={primary} type="submit" value="menus" disabled={busy}>{busy?"保存中…":"設計を保存"}</button>
    </div>}
    {saved&&<p role="status" className="mt-2">設定を保存しました。</p>}
    {error&&<p role="alert" className="mt-2 text-red-800">{error}</p>}
  </form>;
}

function lessonClock(point: number) {
  return String(Math.floor(point / 2)).padStart(2, "0") + (point % 2 ? ":30" : ":00");
}

function LessonDisplayHours({ hours, onChange }: { hours: LessonHours; onChange: (hours: LessonHours) => void }) {
  return <>
    <label>開始<select className={field} value={hours.start} onChange={e => onChange({ ...hours, start: Number(e.target.value) })}>
      {Array.from({ length: hours.end }, (_, point) => <option key={point} value={point}>{lessonClock(point)}</option>)}
    </select></label>
    <label>終了<select className={field} value={hours.end} onChange={e => onChange({ ...hours, end: Number(e.target.value) })}>
      {Array.from({ length: 48 - hours.start }, (_, index) => hours.start + index + 1)
        .map(point => <option key={point} value={point}>{lessonClock(point)}</option>)}
    </select></label>
  </>;
}

function classWeeklyBlocks(classes: SchoolClass[]): LessonTime[] {
  return classes.flatMap(slot => {
    const day = new Date(slot.starts_on+"T00:00:00Z").getUTCDay();
    const rules = slot.schedule_rules?.rules ?? [];
    const weekdays = rules.length ? rules.flatMap(rule => rule.kind==="weekly" ? [rule.weekday] : []) :
      slot.cadence==="weekly" && Number.isFinite(day) ? [day] : [];
    const start = slot.starts_at.slice(0,5);
    const [hour, minute] = start.split(":").map(Number);
    const end = Math.min(1440, hour*60+minute+(slot.duration_minutes ?? 60));
    return weekdays.map(weekday=>({id:slot.id+":"+weekday,weekday,start,
      end:String(Math.floor(end/60)).padStart(2,"0")+":"+String(end%60).padStart(2,"0")}));
  });
}

function renderClassTimetable(select: (weekday: number, start: string, duration: number) => void, duration: number, occupied: LessonTime[], hours: LessonHours) {
  return <LessonWeekCalendar title="定期クラスの開催枠を設定する" times={[]} limit={1} hours={hours} expanded occupied={occupied} fixedDuration={duration}
    onChange={([time]) => {
      const [startHour, startMinute] = time.start.split(":").map(Number);
      const [endHour, endMinute] = time.end.split(":").map(Number);
      select(time.weekday, time.start, (endHour-startHour)*60+endMinute-startMinute);
    }} selectionOnly/>;
}

function LessonWeekCalendar({ title, times, limit, onChange, hours, expanded = false, selectionOnly = false, occupied = [], fixedDuration, durationOptions = [], onlyDay, workShift = false, readOnly = false }: {
  title: string;
  workShift?: boolean;
  readOnly?: boolean;
  expanded?: boolean;
  onlyDay?: number;
  selectionOnly?: boolean;
  occupied?: LessonTime[];
  fixedDuration?: number;
  durationOptions?: number[];
  hours: LessonHours;
  times: LessonTime[];
  limit: number;
  onChange: (times: LessonTime[]) => void;
}) {
  const [weekday, setWeekday] = useState(1);
  const [preset, setPreset] = useState(0);
  const duration = fixedDuration ?? preset;
  const [placed, setPlaced] = useState<{ day: number; start: number; duration: number; id: string } | null>(null);
  const [pickedRange, setPickedRange] = useState<{day:number;start:number;end:number}|null>(null);
  const move = useRef<{ day: number; offset: number; id?: string } | null>(null);
  const [drag, setDrag] = useState<{ day: number; start: number; end: number } | null>(null);
  const [anchor, setAnchor] = useState<{ day: number; point: number } | null>(null);
  const week = onlyDay===undefined ? [1, 2, 3, 4, 5, 6, 0] : [onlyDay];
  const clock = lessonClock;
  function clockAtMinutes(minutes: number) {
    return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
  }
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (viewport.current) viewport.current.scrollLeft = hours.start * 24;
  }, [hours.start, hours.end]);
  function pointAt(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return Math.min(48, Math.max(0, Math.round((event.clientX - bounds.left) / bounds.width * 48)));
  }
  function addRange(day: number, first: number, last: number) {
    if (first === last || times.length >= limit) return;
    const start = clock(Math.min(first, last));
    const end = clock(Math.max(first, last));
    if (times.some(time => time.weekday === day && time.start === start && time.end === end)) return;
    if(onlyDay!==undefined)setPickedRange({day,start:Math.min(first,last),end:Math.max(first,last)});
    onChange([...times, { id: crypto.randomUUID(), weekday: day, start, end }]);
  }
  function finishFixed(day: number, point: number, id?: string) {
    if (duration <= 0 || point*30+duration>1440) return;
    const start = clock(point), end = clockAtMinutes(point*30+duration);
    if (times.some(time=>time.id!==id && time.weekday===day && time.start===start && time.end===end)) return;
    const nextId = id ?? crypto.randomUUID();
    if (!id && times.length>=limit) return;
    const entry = { id:nextId, weekday:day, start, end };
    setPlaced({day,start:point,duration,id:nextId});
    onChange(id && !selectionOnly ? times.map(time=>time.id===id ? entry : time) : [...times,entry]);
  }
  const visiblePlacement = placed && placed.duration===duration && (selectionOnly || times.some(time=>time.id===placed.id)) ? placed : null;
  const range = drag ?? (anchor !== null ? { day: anchor.day, start: anchor.point, end: anchor.point } : onlyDay!==undefined ? pickedRange : null);
  const percent = (time: string) => {
    const [hours, minutes] = time.split(":").map(Number);
    return (hours * 60 + minutes) / 1440 * 100;
  };
  const current = times.filter(time => time.weekday === weekday).sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
  const calendar = <div className="mt-3 grid gap-3">
      {expanded&&<h3 className="font-semibold">{title}</h3>}
      {durationOptions.length>0 && <label className="text-sm">枠の長さ<select className={field} value={preset}
        onChange={event=>{setPreset(Number(event.target.value));setAnchor(null);}}>
        <option value={0}>ドラッグで長さを決める</option>
        {[...new Set(durationOptions)].map(minutes=><option key={minutes} value={minutes}>{minutes}分</option>)}
      </select></label>}
      {duration>0&&<p className="text-sm text-neutral-600">開始時刻を押すと{duration}分の枠を置けます。置いた枠をドラッグして移動できます。</p>}
      {occupied.length>0&&<p className="text-sm font-medium text-blue-800">青：{onlyDay===undefined?"登録済みの定期クラス":"その日の開催予定"}</p>}
      {!readOnly&&<p className="text-sm text-neutral-600">{duration>0?"曜日の行を押して配置し、横にドラッグして時刻を調整します。":"曜日の行で、開始から終了まで横にドラッグします。"}</p>}
      <div className="rounded-lg border border-neutral-200 bg-white p-2 sm:p-3">
        <div className="flex min-w-0">
          <div className="mt-6 w-10 shrink-0">
            {week.map(day=><button key={day} type="button" aria-pressed={weekday===day}
              className={"block h-11 w-full border-b border-neutral-200 text-sm "+(weekday===day?"bg-sky-100 font-bold":"bg-white")}
              onClick={()=>{setWeekday(day);setAnchor(null);}}>{lessonDays[day]}曜</button>)}
          </div>
          <div ref={viewport} tabIndex={0} aria-label={title+"の時間表示"} className="min-w-0 overflow-x-auto"
            style={{width:(hours.end-hours.start)*24}}>
          <div className="w-[1152px]">
            <div className="relative h-6 text-xs tabular-nums">
              {Array.from({length:24},(_,hour)=><span key={hour} className="absolute" style={{left:hour*48}}>{hour}:00</span>)}
            </div>
          {week.map(day => <div key={day}
            className="relative h-11 touch-none select-none border-b border-neutral-200 bg-slate-50"
            aria-hidden="true"
            style={{ backgroundImage: "linear-gradient(to right, #cbd5e1 1px, transparent 1px)", backgroundSize: "24px 100%" }}
            onPointerDown={event => {
              if (readOnly || !event.isPrimary || event.button !== 0 || (times.length >= limit && !duration)) return;
              const point = pointAt(event);
              event.currentTarget.setPointerCapture(event.pointerId);
              setWeekday(day);
              if (duration>0) {
                const moving = visiblePlacement?.day===day && point>=visiblePlacement.start && point<visiblePlacement.start+duration/30;
                const offset = moving ? point-visiblePlacement.start : 0;
                const start = Math.min(Math.floor((1440-duration)/30), Math.max(0,point-offset));
                move.current = {day,offset,id:moving ? visiblePlacement.id : undefined};
                setDrag({day,start,end:start+duration/30});
              } else setDrag({ day, start: point, end: point });
            }}
            onPointerMove={event => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const end = pointAt(event);
              if (duration>0 && move.current) {
                const start = Math.min(Math.floor((1440-duration)/30),Math.max(0,end-move.current.offset));
                setDrag({day,start,end:start+duration/30});
              } else setDrag(currentDrag => currentDrag ? { ...currentDrag, end } : null);
            }}
            onPointerUp={event => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId) || drag?.day !== day) return;
              const end = pointAt(event);
              if (duration>0 && move.current) {
                const start = Math.min(Math.floor((1440-duration)/30),Math.max(0,end-move.current.offset));
                finishFixed(day,start,move.current.id);
                move.current = null;
              } else if (end !== drag.start) {
                addRange(day, drag.start, end);
                setAnchor(null);
              } else if (anchor?.day === day) {
                addRange(day, anchor.point, end);
                setAnchor(null);
              } else setAnchor({ day, point: end });
              setDrag(null);
            }}
            onLostPointerCapture={() => {move.current=null;setDrag(null);}}>
            {occupied.filter(time=>time.weekday===day).map(time=><span key={time.id}
              className={"pointer-events-none absolute min-w-[2px] rounded bg-blue-500 "+(workShift?"top-1 h-2":"inset-y-0")}
              style={{left:percent(time.start)+"%",width:(percent(time.end)-percent(time.start))+"%"}}/>)}
            {visiblePlacement?.day===day && !drag && <span className="pointer-events-none absolute inset-y-1 rounded border-2 border-sky-800"
              style={{left:visiblePlacement.start/48*100+"%",width:duration/1440*100+"%"}}/>}
            {times.filter(time => time.weekday===day && time.start && time.end && time.start<time.end).map(time =>
              <span key={time.id} className={"pointer-events-none absolute inset-y-1 rounded "+(workShift?"bg-violet-200/75":"bg-green-400")}
                style={{ left: percent(time.start)+"%", width: (percent(time.end)-percent(time.start))+"%" }}/>)}
            {range?.day===day && <span className={"pointer-events-none absolute inset-y-1 min-w-[2px] rounded "+(workShift?"bg-violet-200":selectionOnly?"bg-blue-600":"bg-green-400")}
              style={{ left: (Math.min(range.start, range.end)/48*100)+"%", width: (Math.abs(range.end-range.start)/48*100)+"%" }}/>}
          </div>)}
        </div>
        </div>
        </div>
        <p className="min-h-5 text-sm font-medium tabular-nums text-sky-900" aria-live="polite">
          {range ? (range.start===range.end ? lessonDays[range.day]+"曜 "+clock(range.start)+" 開始点" :
            clock(Math.min(range.start, range.end))+"〜"+clock(Math.max(range.start, range.end))) :
            !readOnly&&times.length>=limit ? "登録できる時間帯の上限に達しました。" : "30分刻み"}
        </p>
      </div>
      {!selectionOnly && !readOnly && <>
      <p className="text-sm font-medium">{lessonDays[weekday]}曜日の登録時間</p>
      {current.map(time => {
        const update = (patch: Partial<LessonTime>) =>
          onChange(times.map(item => item.id===time.id ? { ...item, ...patch } : item));
        return <div key={time.id} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-3">
          <label>開始<input className={field} type="time" value={time.start}
            onChange={e => update({ start: e.target.value })}/></label>
          <label>終了{time.end==="24:00" ? <select className={field} value={time.end} onChange={e=>update({end:e.target.value})}>
            {Array.from({length:48},(_,i)=>clock(i+1)).map(value=><option key={value}>{value}</option>)}
          </select> : <input className={field} type="time" value={time.end}
            onChange={e => update({ end: e.target.value })}/>}</label>
          <button className={button} type="button"
            onClick={() => onChange(times.filter(item => item.id!==time.id))}>この時間帯を削除</button>
        </div>;
      })}
      <button className={button+" w-fit"} type="button" disabled={times.length>=limit}
        onClick={() => onChange([...times, { id: crypto.randomUUID(), weekday, start: "09:00", end: "10:00" }])}>
        ＋ 時間帯を追加
      </button>
      </>}
    </div>;
  if (expanded) return <section aria-label={title}>{calendar}</section>;
  return <details className="rounded-lg border border-sky-200 p-3" onToggle={event => {
    if (event.currentTarget.open && viewport.current) viewport.current.scrollLeft = hours.start * 24;
  }}>
    <summary className="cursor-pointer font-semibold">{title}{!selectionOnly&&"（"+times.length+"件）"}</summary>
    {calendar}
  </details>;
}

const scheduleColors = {
  lesson: { label: "個人レッスン", card: "bg-green-100 text-green-950", block: "bg-green-500" },
  class: { label: "定期クラス", card: "bg-blue-100 text-blue-950", block: "bg-blue-500" },
  workshop: { label: "短期講習会", card: "bg-yellow-50 text-yellow-950", block: "bg-yellow-200" },
  event: { label: "イベント", card: "bg-red-100 text-red-950", block: "bg-red-500" },
} as const;
type ScheduleKind = keyof typeof scheduleColors;
const scheduleKinds = ["lesson", "class", "workshop", "event"] as const;

function ScheduleLegend() {
  return <div className="flex flex-wrap gap-2 text-xs">
    {scheduleKinds.map(kind=><span key={kind} className={"rounded px-1.5 py-0.5 "+scheduleColors[kind].card}>
      {scheduleColors[kind].label}
    </span>)}
  </div>;
}

function ClassDesignMonth({ hours = defaultLessonHours, classes, events, canCreate, onCreate, onOpenEvent, onOpenClass, selectedDate, onSelectDate, lessonDesign, onSelectTime, selectionKind, duration, startTime, exceptionStaff, staffFilter, facilityFilter, selectStartOnly = false }: {
  hours?: LessonHours;
  classes: SchoolClass[];
  events: ClassEvent[];
  canCreate?: boolean;
  selectedDate?: string;
  lessonDesign?: unknown;
  exceptionStaff?: LessonStaff;
  staffFilter?: string;
  facilityFilter?: string;
  selectStartOnly?: boolean;
  selectionKind?: ClassEventKind;
  duration?: number;
  startTime?: string;
  onSelectTime?: (date: string, start: string, end: string) => void;
  onSelectDate?: (date: string) => void;
  onCreate?: (kind: ClassEventKind, date: string) => void;
  onOpenEvent?: (event: ClassEvent) => void;
  onOpenClass?: (id: string) => void;
}) {
  const today = classCalendarToday();
  const [month, setMonth] = useState((selectedDate||today).slice(0,7));
  const [day, setDay] = useState(selectedDate||today);
  useEffect(()=>{
    if(selectedDate){setMonth(selectedDate.slice(0,7));setDay(selectedDate);}
  },[selectedDate]);
  const days = classCalendarDays(month);
  const offset = days.length ? (new Date(days[0]+"T00:00:00Z").getUTCDay()+6)%7 : 0;
  const entries = new Map<string, { key: string; title: string; time: string; end?: string; kind: "class" | ClassEventKind; open?: () => void }[]>();
  function add(date: string, entry: NonNullable<ReturnType<typeof entries.get>>[number]) {
    entries.set(date,[...(entries.get(date) ?? []),entry]);
  }
  for (const item of classes) {
    if(facilityFilter&&(item.delivery==="online"||item.location!==facilityFilter))continue;
    for (const date of generateClassDays(item,month,false)) {
      add(date,{key:item.id,title:item.name,time:item.starts_at.slice(0,5),end:calendarEnd(item.starts_at.slice(0,5),item.duration_minutes??60),kind:"class",open:onOpenClass ? ()=>onOpenClass(item.id) : undefined});
    }
  }
  for (const event of events) {
    const formatter = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",dateStyle:"short",timeStyle:"short"});
    for (const session of event.class_event.sessions ?? [event.class_event]) {
      if(facilityFilter&&session.location!==facilityFilter)continue;
      const instant = new Date(session.startsAt);
      if (!Number.isFinite(instant.getTime())) continue;
      const [date,time] = formatter.format(instant).split(" ");
      if (date.slice(0,7)!==month) continue;
      const endAt = !event.class_event.sessions && event.class_event.endsAt;
      const end = endAt ? formatter.format(new Date(endAt)).split(" ") : null;
      add(date,{key:event.id+session.startsAt,title:event.title,time,end:end ? (end[0]===date?end[1]:"24:00") : session.durationMinutes ? calendarEnd(time,session.durationMinutes) : undefined,kind:event.class_event.sessions?"workshop":"event",open:onOpenEvent ? ()=>onOpenEvent(event) : undefined});
    }
  }
  function shift(offset: number) {
    const next = shiftCalendarMonth(month,offset);
    setMonth(next);setDay(next+"-01");
  }
  const selected = [...(entries.get(day) ?? [])].sort((a,b)=>a.time.localeCompare(b.time));
  const weekday = new Date(day+"T00:00:00Z").getUTCDay();
  const lesson = readLessonDesign(lessonDesign);
  const availabilityOn = (date: string) => {
    const dayOfWeek = new Date(date+"T00:00:00Z").getUTCDay();
    return (exceptionStaff?[exceptionStaff]:lesson.staff.filter(person=>!staffFilter||person.id===staffFilter)).flatMap(person=>
      availableStaffTimes(person,date,dayOfWeek).map(time=>({...time,name:person.name})));
  };
  const availability = facilityFilter ? [] : availabilityOn(day);
  const originalShift = exceptionStaff?.times.filter(time=>time.weekday===weekday) ?? [];
  const occupied = selected.map(entry=>({id:entry.key,weekday,start:entry.time,end:entry.end??entry.time,kind:entry.kind}));
  return <details open={onSelectDate||staffFilter!==undefined ? true : undefined} className="rounded-lg border border-sky-200 bg-white p-3">
    <summary className="cursor-pointer font-semibold">{exceptionStaff?"勤務できない日を選ぶ":onSelectDate?"カレンダーで開催日を選ぶ":"月間カレンダー"}</summary>
    <div className="grid gap-4 lg:grid-cols-2"><div className="min-w-0">
    <div className="my-3 flex items-center justify-between gap-2">
      <button type="button" className={button} onClick={()=>shift(-1)}>前月</button>
      <strong>{month.replace("-","年")}月</strong>
      <button type="button" className={button} onClick={()=>shift(1)}>翌月</button>
    </div>
    <div className="mb-2"><ScheduleLegend/></div>
    <div className="grid grid-cols-7 gap-1 text-center text-sm">
      {[1,2,3,4,5,6,0].map(index=><strong key={index}>{lessonDays[index]}</strong>)}
      {Array.from({length:offset},(_,index)=><span key={"empty"+index}/>)}
      {days.map(date=><button key={date} type="button" aria-pressed={date===day} aria-label={date}
        className={"min-h-11 min-w-0 rounded border p-1 text-left "+(date===day?"border-sky-700 bg-sky-50":"border-neutral-200")}
        onClick={()=>{setDay(date);onSelectDate?.(date);}}>
        <span>{Number(date.slice(-2))}</span>
        {exceptionStaff&&(exceptionStaff.daysOff.includes(date)||exceptionStaff.unavailable?.some(item=>item.date===date))&&<span className="block rounded bg-neutral-100 px-1 text-xs text-neutral-700">{exceptionStaff.daysOff.includes(date)?"終日休み":"勤務不可"}</span>}
        {scheduleKinds.filter(kind=>entries.get(date)?.some(item=>item.kind===kind)).map(kind=>
          <span key={kind} aria-hidden="true" className={"mt-0.5 block h-1.5 rounded "+scheduleColors[kind].block}/>)}
      </button>)}
    </div>
    </div><div className="mt-4 grid min-w-0 content-start gap-2">
      <strong>{day}の予定</strong>
      {selected.length===0&&<p className="text-sm text-neutral-600">予定はありません。</p>}
      {selected.map(entry=>entry.open?<button key={entry.key} type="button" className={button+" text-left "+scheduleColors[entry.kind].card}
        onClick={entry.open}>{entry.time}{entry.end?"〜"+entry.end:" 開始"} {entry.title}</button>:<p key={entry.key} className={"rounded p-2 "+scheduleColors[entry.kind].card}>{entry.time}{entry.end?"〜"+entry.end:" 開始"} {entry.title}</p>)}
      {exceptionStaff&&originalShift.length>0&&<section className="rounded bg-neutral-100 p-2">
        <strong>元のシフト</strong>
        {originalShift.map(time=><p key={time.id}>{time.start}〜{time.end}</p>)}
      </section>}
      {availability.length>0&&<section className="rounded bg-slate-100 p-2"><strong>スタッフの勤務可能時間</strong>
        {availability.map(time=><p key={time.id}>{time.start}〜{time.end} {time.name}</p>)}</section>}
      {(selectedDate||!onSelectDate)&&<ClassDayTimeline hours={hours} key={day} occupied={occupied} availability={availability} originalShift={originalShift}
        startOnly={selectStartOnly} selectionKind={selectionKind} exceptionMode={Boolean(exceptionStaff)} exceptions={(exceptionStaff?.unavailable??[]).filter(item=>item.date===day).map((item,index)=>({...item,id:String(index),weekday}))} selectedRange={selectedDate===day&&startTime&&duration ? {start:startTime,end:calendarEnd(startTime,duration)} : undefined} onSelect={onSelectTime ? (start,end)=>onSelectTime(day,start,end) : undefined}/>}
      {onCreate&&<div className="flex flex-wrap gap-2">
        <button type="button" className={addButton} disabled={!canCreate} onClick={()=>onCreate("workshop",day)}>＋短期講習会を作る</button>
        <button type="button" className={addButton} disabled={!canCreate} onClick={()=>onCreate("event",day)}>＋イベントを作る</button>
      </div>}
    </div></div>
  </details>;
}

function calendarEnd(start: string, duration: number) {
  const [hour,minute]=start.split(":").map(Number);
  const end=Math.min(1440,hour*60+minute+duration);
  return String(Math.floor(end/60)).padStart(2,"0")+":"+String(end%60).padStart(2,"0");
}

function ClassDayTimeline({ hours, occupied, availability, startOnly, onSelect, selectedRange, exceptionMode = false, exceptions = [], originalShift = [], selectionKind = "event" }: {
  hours: LessonHours;
  occupied: (LessonTime & {kind: ClassEventKind | "class"})[];
  selectionKind?: ClassEventKind;
  availability: LessonTime[];
  selectedRange?: {start:string;end:string};
  exceptionMode?: boolean;
  exceptions?: LessonTime[];
  originalShift?: LessonTime[];
  startOnly: boolean;
  onSelect?: (start: string, end: string) => void;
}) {
  const [range,setRange]=useState<{start:number;end:number}|null>(null);
  const origin=useRef<number|null>(null);
  const viewport=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(viewport.current)viewport.current.scrollLeft=hours.start*24;},[hours.start,hours.end]);
  const minutes=(time:string)=>{
    const [hour,minute]=time.split(":").map(Number);
    return hour*60+minute;
  };
  const visibleRange = range ?? (selectedRange ? {start:minutes(selectedRange.start)/30,end:minutes(selectedRange.end)/30} : null);
  function point(event:PointerEvent<HTMLDivElement>){
    const bounds=event.currentTarget.getBoundingClientRect();
    return Math.max(0,Math.min(48,Math.round((event.clientX-bounds.left)/bounds.width*48)));
  }
  function blocks(times:LessonTime[],color:string){
    return times.map(time=><span key={time.id} className={"absolute inset-y-1 min-w-[2px] rounded "+color}
      style={{left:minutes(time.start)/1440*100+"%",width:Math.max(0,minutes(time.end)-minutes(time.start))/1440*100+"%"}}/>);
  }
  const grid={backgroundImage:"linear-gradient(to right,#cbd5e1 1px,transparent 1px)",backgroundSize:"24px 100%"};
  return <section className="min-w-0 rounded-lg border border-neutral-200 p-2" aria-label="その日のタイムテーブル">
    <h4 className="font-semibold">その日のタイムテーブル</h4>
    {onSelect&&<p className="text-sm text-neutral-600">{exceptionMode?"時間軸を横にドラッグして勤務不可時間を追加します。":startOnly?"時間軸を押して開始時刻を選びます。":"時間軸を横にドラッグして開始・終了時刻を選びます。"}</p>}
    <div ref={viewport} className="mt-2 overflow-x-auto" style={{maxWidth:(hours.end-hours.start)*24}} tabIndex={0} aria-label="時刻を横にスクロール">
      <div className="w-[1152px]">
        <div className="relative h-6 text-xs tabular-nums">
          {Array.from({length:24},(_,hour)=><span key={hour} className="absolute" style={{left:hour*48}}>{hour}:00</span>)}
        </div>
        {exceptionMode&&originalShift.length>0&&<div className="relative mt-1 h-8 bg-neutral-50" style={grid} aria-label="元のシフトと勤務可能時間">
          {blocks(originalShift,"bg-neutral-200")}
          {blocks(availability,"bg-violet-200")}
        </div>}
        {scheduleKinds.map(kind=>{
          if(kind==="lesson")return null;
          const times = occupied.filter(time=>time.kind===kind);
          return times.length>0&&<div key={kind} className={"relative mt-1 h-8 "+scheduleColors[kind].card}
            style={grid} aria-label={scheduleColors[kind].label}>
            {blocks(times,scheduleColors[kind].block)}
          </div>;
        })}
        {!exceptionMode&&availability.length>0&&<div className="relative mt-1 h-8 bg-slate-100" style={grid} aria-label="スタッフの勤務可能時間">{blocks(availability,"bg-violet-200")}</div>}
        {exceptions.length>0&&<div className="relative mt-1 h-8 bg-neutral-100" style={grid} aria-label="勤務不可時間">{blocks(exceptions,"bg-neutral-200")}</div>}
        {onSelect&&<div className={"relative mt-1 h-11 bg-sky-50 "+(startOnly?"touch-pan-x":"touch-none select-none")} style={grid}
          aria-hidden="true" onPointerDown={event=>{
            if(!event.isPrimary||event.button!==0)return;
            origin.current=Math.min(47,point(event));
            if(!startOnly)event.currentTarget.setPointerCapture(event.pointerId);
          }} onPointerMove={event=>{
            if(startOnly||origin.current===null||!event.currentTarget.hasPointerCapture(event.pointerId))return;
            const end=point(event);
            setRange({start:Math.min(origin.current,end),end:Math.max(origin.current,end)});
          }} onPointerCancel={()=>{origin.current=null;setRange(null);}} onPointerUp={event=>{
            if(origin.current===null)return;
            const first=origin.current,last=point(event);
            origin.current=null;
            if(startOnly&&Math.abs(last-first)>1)return;
            const start=startOnly?first:Math.min(first,last);
            const end=startOnly?start:Math.max(first,last);
            if(!startOnly&&start===end)return;
            setRange({start,end});
            onSelect(lessonClock(start),lessonClock(end));
            if(selectionKind==="workshop"||exceptionMode)setRange(null);
          }}>
          {visibleRange&&<span className={"pointer-events-none absolute inset-y-1 min-w-[3px] rounded "+(exceptionMode?"bg-neutral-500":scheduleColors[selectionKind].block)}
            style={{left:visibleRange.start*24,width:(visibleRange.end-visibleRange.start)*24}}/>}
        </div>}
      </div>
    </div>
    {exceptionMode ? <p className="mt-2 text-xs text-neutral-600">薄いグレー：勤務不可になった時間 ／ 薄い紫：勤務可能時間</p> : <div className="mt-2"><ScheduleLegend/>{availability.length>0&&<p className="text-xs text-neutral-600">薄い紫：スタッフの勤務可能時間</p>}</div>}
  </section>;
}

function availableStaffTimes(person: LessonStaff, date: string, weekday: number): LessonTime[] {
  if (person.daysOff.includes(date)) return [];
  const unavailable = (person.unavailable ?? []).filter(item=>item.date===date);
  return person.times.filter(time=>time.weekday===weekday).flatMap(time=>{
    let parts = [time];
    for (const block of unavailable) {
      parts = parts.flatMap(part=>{
        if (block.start>=part.end || block.end<=part.start) return [part];
        const remaining: LessonTime[] = [];
        if (part.start<block.start) remaining.push({...part,end:block.start});
        if (block.end<part.end) remaining.push({...part,start:block.end});
        return remaining;
      });
    }
    return parts.map(part=>({...part,id:part.id+":"+part.start}));
  });
}

function readArchivedServiceRefs(raw:unknown):string[]{
  if(typeof raw!=="string")return [];
  try{
    const value:unknown=JSON.parse(raw);
    return Array.isArray(value)?value.filter((item):item is string=>typeof item==="string"&&item.length<=300):[];
  }catch{return [];}
}

function readFacilities(raw: unknown): string[] {
  if(typeof raw!=="string")return [];
  try {
    const names: unknown=JSON.parse(raw);
    return Array.isArray(names) ? names.filter((name): name is string=>typeof name==="string") : [];
  } catch {return [];}
}

function FacilitySetup({ facilities, busy, save, hours, facilityHours }: {
  hours: LessonHours;
  facilityHours: FacilityHours;
  facilities: string[];
  busy: boolean;
  save: (names: string[], openingHours: FacilityHours)=>Promise<boolean>;
}) {
  const [rows,setRows]=useState(()=>facilities.map((name,index)=>({id:String(index),name,times:facilityOpeningTimes(facilityHours,name)})));
  const names=rows.map(row=>row.name.trim());
  const valid=names.every(Boolean)&&new Set(names).size===names.length&&rows.every(row=>row.times.every(time=>time.start&&time.end&&time.start<time.end));
  return <details className="rounded-lg border border-neutral-200 bg-white p-3"><summary className="cursor-pointer font-semibold">施設を登録する</summary><form className="mt-3 grid gap-3" onSubmit={event=>{
    event.preventDefault();
    if(!busy&&valid)void save(names,Object.fromEntries(rows.map(row=>[row.name.trim(),row.times])));
  }}>
    <p className="text-sm text-neutral-600">教室や施術台など、使う場所・設備を一つずつ登録します。</p>
    {rows.map((row,index)=><div key={row.id} className="min-w-0 rounded-lg border p-3"><div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1">施設名<input required maxLength={100} className={field} value={row.name}
        onChange={event=>setRows(current=>current.map((item,i)=>i===index?{...item,name:event.target.value}:item))}/></label>
      <button type="button" className={button} onClick={()=>setRows(current=>current.filter(item=>item.id!==row.id))}>削除</button>
    </div>
    <LessonWeekCalendar title={(row.name.trim()||"新しい施設")+"の営業時間"} hours={hours} times={row.times} limit={40}
      onChange={times=>setRows(current=>current.map(item=>item.id===row.id?{...item,times}:item))}/>
    </div>)}
    {!valid&&<p className="text-sm text-red-800">施設名の空欄・重複と、営業時間の開始・終了を確認してください。</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={busy||rows.length>=50}
        onClick={()=>setRows(current=>[...current,{id:crypto.randomUUID(),name:"",times:[]}])}>＋ 施設を追加</button>
      <button className={primary} disabled={busy||!valid}>施設を保存</button>
    </div>
  </form></details>;
}

function readCalendarHours(raw: unknown): LessonHours | undefined {
  if(typeof raw!=="string")return undefined;
  try {
    const hours=JSON.parse(raw);
    if(Number.isInteger(hours?.start)&&Number.isInteger(hours?.end)&&hours.start>=0&&hours.end<=48&&hours.start<hours.end)return hours;
  }catch{}
}

type ClassStartTab="home"|"classes"|"operation";

function DesignCalendarSettings({initial,initialTab,save}: {initial:LessonHours;initialTab:unknown;save:(hours:LessonHours,startTab:ClassStartTab)=>Promise<void>}) {
  const [hours,setHours]=useState(initial);
  const [startTab,setStartTab]=useState<ClassStartTab>(initialTab==="classes"||initialTab==="operation"?initialTab:"home");
  const sampleStart=lessonClock(hours.start);
  const sampleEnd=lessonClock(Math.min(hours.end,hours.start+3));
  const samples=(["class","workshop","event"] as const).map((kind,index)=>({
    id:kind,kind,weekday:1,start:lessonClock(Math.min(hours.end-1,hours.start+index)),
    end:lessonClock(Math.min(hours.end,hours.start+index+3)),
  }));
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  return <form className={panel+" grid gap-3"} onSubmit={async event=>{
    event.preventDefault();
    if(busy)return;
    setBusy(true);setMessage("");
    try{await save(hours,startTab);setMessage("表示設定を保存しました。");}
    catch(cause){setMessage(cause instanceof Error?cause.message:"表示設定を保存できませんでした。");}
    finally{setBusy(false);}
  }}>
    <label className="grid gap-1 text-sm">
      <span className="font-bold">事業を開いたときの初期画面</span>
      <select className={field+" w-fit"} value={startTab} onChange={event=>setStartTab(event.target.value as ClassStartTab)}>
        <option value="home">事業ホーム</option>
        <option value="classes">設計</option>
        <option value="operation">運営</option>
      </select>
      <span className="text-neutral-600">準備が済んだら「運営」を選ぶと、次にこの事業を開いたときに運営画面から始められます。</span>
    </label>
    <h3 className="mt-3 font-bold">事業共通のカレンダー表示</h3>
    <div className="flex flex-wrap gap-3"><LessonDisplayHours hours={hours} onChange={setHours}/></div>
    <p className="text-sm">初期表示 {lessonClock(hours.start)}〜{lessonClock(hours.end)}</p>
    <p className="text-sm text-neutral-600">表示例（架空の予定）</p>
    <ClassDayTimeline hours={hours} occupied={samples} availability={[{id:"sample-staff",weekday:1,start:sampleStart,end:sampleEnd}]} startOnly={false}/>
    <button className={primary+" w-fit"} disabled={busy}>表示設定を保存</button>
    {message&&<p role="status">{message}</p>}
  </form>;
}

function CourseReference({products,slots}:{products:NamedClassProduct[];slots:SchoolClass[]}) {
  const [copyMessage,setCopyMessage]=useState("");
  if(!products.length)return null;
  return <section className="grid gap-2" aria-label="既存のコースを参照する">
    <h4 className="font-semibold">既存のコースを参照する</h4>
    {products.map(product=><details key={product.id} className="rounded-lg border border-neutral-200 bg-white p-3">
      <summary className="cursor-pointer font-medium">{product.name}</summary>
      <div className="mt-3 grid select-text gap-2 text-sm">
        {product.design.description&&<>
          <p className="whitespace-pre-wrap break-words">{product.design.description}</p>
          <button type="button" className={button+" w-fit"} onClick={async()=>{
            try{await navigator.clipboard.writeText(product.design.description);setCopyMessage(product.name+"の内容をコピーしました。");}
            catch{setCopyMessage("文章を選択してコピーしてください。");}
          }}>コース内容をコピー</button>
        </>}
        <p>{product.design.walkInFee!=null ? "参加費 "+money(product.design.walkInFee) : "月謝 "+money(product.design.monthlyFee)} · 定員 {product.design.capacity}人</p>
        <ul>{slots.filter(slot=>slot.product_id===product.id).sort(compareClassWeeklySchedule).map(slot=>
          <li key={slot.id}>{slot.name} · {classSchedule(slot)}</li>)}</ul>
      </div>
    </details>)}
    {copyMessage&&<p role="status" className="text-sm text-neutral-700">{copyMessage}</p>}
  </section>;
}

type FacilityHours = Record<string, LessonTime[]>;

function readFacilityHours(raw: unknown): FacilityHours {
  if(typeof raw!=="string")return {};
  try {
    const value: unknown=JSON.parse(raw);
    if(value&&typeof value==="object"&&!Array.isArray(value))return Object.fromEntries(
      Object.entries(value).filter(([,times])=>Array.isArray(times)));
  } catch {}
  return {};
}

function intersectLessonTimes(left: LessonTime[], right: LessonTime[]): LessonTime[] {
  return left.flatMap(a=>right.flatMap(b=>{
    if(a.weekday!==b.weekday)return [];
    const start=a.start>b.start?a.start:b.start;
    const end=a.end<b.end?a.end:b.end;
    return start<end?[{id:a.id+":"+b.id,weekday:a.weekday,start,end}]:[];
  }));
}

function LessonAvailability({menu,staff,facilityHours,hours}: {
  menu: LessonMenu; staff: LessonStaff[]; facilityHours: FacilityHours; hours: LessonHours;
}) {
  const assigned=staff.filter(person=>person.menuIds.includes(menu.id));
  const people=assigned.length?assigned:staff;
  const venueHours=menu.facility ? facilityOpeningTimes(facilityHours,menu.facility) : undefined;
  const candidates=people.flatMap(person=>{
    const atFacility=menu.facility ? intersectLessonTimes(person.times,venueHours??[]) : person.times;
    const applicable=menu.times.length ? intersectLessonTimes(atFacility,menu.times) : atFacility;
    return applicable.map(time=>({...time,id:person.id+":"+time.id}));
  });
  return <section className="rounded-lg border border-green-200 p-3">
    <h4 className="font-semibold">提供できる時間の候補</h4>
    <p className="text-sm text-neutral-600">{menu.facility||"施設の指定なし"} ／ 担当：{people.map(person=>person.name).join("、")||"未設定"}</p>
    {menu.facility&&!venueHours?.length&&<p className="text-sm">選んだ施設の営業時間を「スタッフ・施設の準備」で設定してください。</p>}
    {!people.length&&<p className="text-sm">「メニュー」で担当者を選んでください。</p>}
    {candidates.length ? <LessonWeekCalendar title="候補の週間タイムテーブル" hours={hours} times={candidates} limit={0}
      onChange={()=>{}} expanded readOnly/> : <p className="text-sm text-neutral-600">条件が重なる時間帯はありません。</p>}
    <p className="text-xs text-neutral-600">通常の週間設定から計算した候補です。日付ごとの休みや予約状況は含みません。</p>
  </section>;
}

function facilityOpeningTimes(hours: FacilityHours, name: string): LessonTime[] {
  return Object.prototype.hasOwnProperty.call(hours,name) ? hours[name] : [];
}
