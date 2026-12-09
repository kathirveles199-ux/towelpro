import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard, Factory, ClipboardList, PencilLine, Users, Clock3, Cog,
  Wrench, Package, Boxes, BadgeCheck, IndianRupee, Truck, BarChart3,
  Settings, CalendarDays, Menu, X, Search, Plus, History,
  CheckCircle2, AlertTriangle, CircleDot, Save, ArrowUpRight, CalendarClock,
  ChevronLeft, ChevronRight, ClipboardCheck, FileText, Layers, PackageCheck,
  PlusCircle, Trash2, UserRound, Workflow
} from 'lucide-react';
import './styles.css';
import './job-orders.css';
import './production-workflow.css';
import './tailor-portal.css';

const navItems = [
  ['Dashboard','dashboard',LayoutDashboard],
  ['Production Floor (Live)','floor',Factory],
  ['Job Orders','orders',ClipboardList],
  ['Production Entry','production',PencilLine],
  ['Employee Management','employees',Users],
  ['Attendance & Hours','attendance',Clock3],
  ['Machine Management','machines',Cog],
  ['Repair & Maintenance','maintenance',Wrench],
  ['Material Receiving','materials',Package],
  ['Inventory & Consumables','inventory',Boxes],
  ['QC & Approval','quality',BadgeCheck],
  ['Piece Rate Management','piece',IndianRupee],
  ['Finished Goods','finished',Package],
  ['Delivery & Dispatch','delivery',Truck],
  ['Reports & Analytics','reports',BarChart3],
  ['Settings & Masters','settings',Settings],
];
const employeeNavItems = [
  ['Home','employee-home',LayoutDashboard],
  ['Stitching Entry','employee-production',PencilLine],
  ['My Production','my-production',History],
];
const supervisorNavItems = [
  ['Supervisor Dashboard','supervisor-dashboard',LayoutDashboard],
  ['Employee Monitoring','employee-monitoring',Users],
  ['Production Approval','supervisor-approval',ClipboardCheck],
  ['Production Handover','production-handover',Workflow],
];
const titles = Object.fromEntries([...navItems,...employeeNavItems,...supervisorNavItems].map(([label,key])=>[key,label]));
titles['employee-home']='Tailor Home';
titles['employee-production']='Stitching Entry';
titles['my-production']='My Stitching';
const fmt = n => Number(n||0).toLocaleString('en-IN');
const initialProductivityRateConfig={
 category:'₹2 towel category',
 basicRate:0.80,
 maxRate:1.20,
 tiers:[
  {from:0,to:100,rate:0.80},
  {from:100,to:120,rate:0.90},
  {from:120,to:140,rate:1.00},
  {from:140,to:150,rate:1.10},
  {from:150,to:null,rate:1.20},
 ],
};
const productivityMilestones=[50,75,100,120,140,150];
const previewEmployeeId='E002';
const previewSupervisorId='SV-001';

function calculateProductivityRate(approvedQuantity,target,rateConfig){
 const approved=Math.max(0,Number(approvedQuantity)||0);
 const dailyTarget=Math.max(0,Number(target)||0);
 const tiers=rateConfig?.tiers||initialProductivityRateConfig.tiers;
 const breakdown=tiers.map(tier=>{
  const lower=dailyTarget*tier.from/100;
  const upper=tier.to===null?Infinity:dailyTarget*tier.to/100;
  const quantity=dailyTarget?Math.max(0,Math.min(approved,upper)-lower):0;
  return {...tier,quantity,amount:quantity*tier.rate};
 });
 const nextTier=tiers.find(tier=>tier.to===null||approved<dailyTarget*tier.to/100)||tiers[tiers.length-1];
 return {
  approved,
  achievement:dailyTarget?approved/dailyTarget*100:0,
  total:breakdown.reduce((sum,tier)=>sum+tier.amount,0),
  breakdown,
  nextPieceRate:nextTier?.rate||rateConfig?.basicRate||0,
 };
}
function formatCurrency(amount){
 return Number(amount||0).toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2});
}
function stitchMeasurementLabel(value){
 const normalized=String(value||'').trim().replace(/\s+inch$/i,'');
 return normalized?`${normalized} inch`:'—';
}
function specificationStitch(specification){
 return specification?.stitches?.find(stitch=>stitchOptions.includes(stitch))||'1/2';
}
function formatPrototypeDate(date){
 return new Date(`${date}T12:00:00`).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
}
function formatFocusTime(totalSeconds){
 const hours=Math.floor(totalSeconds/3600);
 const minutes=Math.floor((totalSeconds%3600)/60);
 const seconds=totalSeconds%60;
 return [hours,minutes,seconds].map(value=>String(value).padStart(2,'0')).join(':');
}
function findDuplicateProductionEntry(entries,candidate,excludeId=''){
 return entries.find(entry=>entry.id!==excludeId&&entry.employeeId===candidate.employeeId&&entry.jobId===candidate.jobId&&entry.date===candidate.date&&entry.reportType===candidate.reportType&&entry.interval===candidate.interval);
}
function reportIntervalLabel(type){
 if(type==='half-hourly')return 'Half-hourly';
 if(type==='hourly')return 'Hourly';
 return 'Shift';
}
function latestSubmissionEvent(entry){
 return [...(entry.history||[])].reverse().find(event=>event.action==='Submitted'||event.action==='Resubmitted');
}
function latestSubmissionTime(entry){
 return Date.parse(entry.submittedAt||latestSubmissionEvent(entry)?.at||'')||0;
}
function latestSubmittedEntry(entries){
 return [...entries].sort((a,b)=>latestSubmissionTime(b)-latestSubmissionTime(a))[0];
}
function productionTimeIntervals(type){
 const length=type==='half-hourly'?30:60;
 const format=minutes=>`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
 return Array.from({length:720/length},(_,index)=>{
  const start=360+index*length;
  return `${format(start)}–${format(start+length)}`;
 });
}
function nextProductionEntryId(entries,date){
 const year=(date||demoToday).slice(0,4);
 const sequence=entries.filter(entry=>entry.id.startsWith(`PE-${year}-`)).reduce((max,entry)=>Math.max(max,Number(entry.id.split('-').pop())||0),0)+1;
 return `PE-${year}-${String(sequence).padStart(3,'0')}`;
}

const initialMachines = Array.from({length:20},(_,i)=>{
  const n=i+1;
  const status = n===2 || n===20 ? 'Not Assigned' : n===8 || n===18 ? 'Idle' : n===13 ? 'Maintenance' : 'Operating';
  const names = ['Ramesh','—','Kavitha','Selvi','Priya','Meena','Anitha','—','Divya','Latha','Kumar','Mani','—','Sangeetha','Vijaya','Nagaraj','Geetha','—','Revathi','—'];
  const qty = status==='Operating' ? 190+(n*13)%100 : 0;
  return {no:n,name:names[i],qty,target:300,rate:status==='Operating'?24+(n%8):0,status,model:'DDL-8700',job:status==='Operating'?'JO-2026-001':'—',item:status==='Operating'?'Bath Towel (70 × 140)':'—'};
});
const initialOrders = [
 {
  id:'JO-2026-001',recordType:'Confirmed',status:'In Production',customer:'ABC Textiles',contactPerson:'Illustrative contact',
  customerReference:'ABC-PO-842',date:'2026-12-01',dueDate:'2026-12-12',
  productionModel:'Mixed Manufacturing',materialOwnership:'Mixed',qty:5000,completed:2840,batchId:'B-2026-001',machines:['M-05','M-06'],
  specifications:[
   {type:'Bath Towel',dimensions:'70 × 140 cm',gsm:450,colour:'White',fabric:'Cotton terry',design:'Solid',borders:'Dobby border',branding:'Woven label',packaging:'Individual polybag',quantity:3000},
   {type:'Hand Towel',dimensions:'40 × 60 cm',gsm:400,colour:'White',fabric:'Cotton terry',design:'Solid',borders:'Standard hem',branding:'Woven label',packaging:'Set of 2',quantity:2000},
  ],
  materials:[
   {type:'Fabric rolls',description:'Cotton terry, white',quantity:1200,receivedQuantity:800,unit:'kg',ownership:'Customer-owned',source:'Direct receipt against Job Order',availability:'Partially available',expectedReceiptDate:'2026-12-08'},
   {type:'Yarn',description:'Matching border yarn',quantity:80,receivedQuantity:80,unit:'kg',ownership:'Factory-owned',source:'Allocate from Existing Inventory',availability:'Available',expectedReceiptDate:''},
  ],
  stages:['Fabric preparation','Cutting','Stitching','Finishing','Quality Check','Packing'],
  quality:{inspected:2840,approved:2820,rework:15,rejected:5},
  dispatches:[],
  activity:[
   {date:'06 Dec 2026',message:'Illustrative production progress updated to 2,840 pieces.'},
   {date:'05 Dec 2026',message:'Illustrative material receipt recorded: 800 kg of customer-owned cotton terry fabric rolls.'},
   {date:'03 Dec 2026',message:'Illustrative machine allocation: M-05 and M-06 assigned to batch B-2026-001.'},
   {date:'02 Dec 2026',message:'Illustrative production plan set for 5,000 pieces with a 12 Dec 2026 completion target.'},
   {date:'01 Dec 2026',message:'Job order confirmed by customer.'},
  ],
 },
 {
  id:'JO-2026-002',recordType:'Confirmed',status:'Awaiting Material',customer:'Southern Towels',contactPerson:'Illustrative contact',
  customerReference:'ST/PO/116',date:'2026-12-03',dueDate:'2026-12-18',
  productionModel:'Customer-Supplied Processing',materialOwnership:'Customer-owned',qty:3000,completed:0,batchId:'B-2026-002',machines:[],
  specifications:[{type:'Bath Towel',dimensions:'75 × 150 cm',gsm:500,colour:'Navy',fabric:'Cotton terry',design:'Solid',borders:'Dobby border',branding:'Embroidered logo',packaging:'Carton, 20 pcs',quantity:3000}],
  materials:[{type:'Cut towel pieces',description:'Navy, logo-ready panels',quantity:3000,receivedQuantity:0,unit:'pieces',ownership:'Customer-owned',source:'Direct receipt against Job Order',availability:'Awaiting receipt',expectedReceiptDate:'2026-12-10'}],
  stages:['Cutting','Stitching','Finishing','Quality Check','Packing'],quality:{inspected:0,approved:0,rework:0,rejected:0},dispatches:[],
  activity:[{date:'03 Dec 2026',message:'Confirmed; waiting for customer-supplied cut pieces.'}],
 },
 {
  id:'JO-2026-003',recordType:'Confirmed',status:'Ready for Production',customer:'Sri Murugan Textiles',contactPerson:'Illustrative contact',
  customerReference:'SMT-4431',date:'2026-12-04',dueDate:'2026-12-15',
  productionModel:'Own Manufacturing',materialOwnership:'Factory-owned',qty:2500,completed:0,batchId:'B-2026-003',machines:['M-03'],
  specifications:[{type:'Face Towel',dimensions:'30 × 30 cm',gsm:350,colour:'Assorted',fabric:'Cotton terry',design:'Solid',borders:'Standard hem',branding:'None',packaging:'Bulk carton',quantity:2500}],
  materials:[{type:'Yarn / raw materials',description:'Cotton yarn, assorted colours',quantity:220,receivedQuantity:220,unit:'kg',ownership:'Factory-owned',source:'Allocate from Existing Inventory',availability:'Available',expectedReceiptDate:''}],
  stages:['Weaving','Dyeing','Cutting','Stitching','Finishing','Quality Check','Packing'],
  quality:{inspected:0,approved:0,rework:0,rejected:0},dispatches:[],
  activity:[{date:'04 Dec 2026',message:'Materials checked; order is ready for production.'}],
 },
 {
  id:'JO-2026-004',recordType:'Confirmed',status:'Partially Completed',customer:'Coastal Home Linens',contactPerson:'Illustrative contact',
  customerReference:'CHL-2026-77',date:'2026-11-25',dueDate:'2026-12-09',
  productionModel:'Customer-Supplied Processing',materialOwnership:'Customer-owned',qty:1800,completed:900,batchId:'B-2026-004',machines:['M-07'],
  specifications:[{type:'Bath Towel',dimensions:'70 × 140 cm',gsm:420,colour:'Sand',fabric:'Customer-supplied fabric',design:'Stripe',borders:'Fringed edge',branding:'Woven label',packaging:'Pair, paper band',quantity:1800}],
  materials:[{type:'Almost-finished towels',description:'Hem and branding pending',quantity:1800,receivedQuantity:1800,unit:'pieces',ownership:'Customer-owned',source:'Direct receipt against Job Order',availability:'Available',expectedReceiptDate:''}],
  stages:['Finishing','Quality Check','Packing'],quality:{inspected:880,approved:860,rework:15,rejected:5},
  dispatches:[{date:'2026-12-05',challan:'CHL-DC-18',quantity:400,status:'Part dispatched'}],
  activity:[{date:'05 Dec 2026',message:'First partial dispatch of 400 pieces recorded.'},{date:'02 Dec 2026',message:'Finishing started on received semi-finished towels.'}],
 },
 {
  id:'JO-2026-005',recordType:'Confirmed',status:'Completed',customer:'Metro Hospitality Supply',contactPerson:'Illustrative contact',
  customerReference:'MHS-PO-290',date:'2026-11-18',dueDate:'2026-12-05',
  productionModel:'Own Manufacturing',materialOwnership:'Factory-owned',qty:1200,completed:1200,batchId:'B-2026-005',machines:['M-02'],
  specifications:[{type:'Hand Towel',dimensions:'40 × 70 cm',gsm:380,colour:'White',fabric:'Cotton terry',design:'Solid',borders:'Standard hem',branding:'Woven label',packaging:'Carton, 50 pcs',quantity:1200}],
  materials:[{type:'Yarn / raw materials',description:'Cotton yarn, white',quantity:90,receivedQuantity:90,unit:'kg',ownership:'Factory-owned',source:'Allocate from Existing Inventory',availability:'Available',expectedReceiptDate:''}],
  stages:['Weaving','Dyeing','Cutting','Stitching','Finishing','Quality Check','Packing'],
  quality:{inspected:1200,approved:1200,rework:0,rejected:0},
  dispatches:[{date:'2026-12-05',challan:'MHS-DC-32',quantity:1200,status:'Dispatched'}],
  activity:[{date:'05 Dec 2026',message:'Order completed and fully dispatched.'}],
 },
 {id:'ENQ-2026-006',recordType:'Enquiry',status:null,customer:'Illustrative Wholesale Group',contactPerson:'Illustrative contact',customerReference:'Enquiry 006',date:'2026-12-06',dueDate:'2026-12-28',productionModel:'Own Manufacturing',materialOwnership:'Factory-owned',qty:2400,completed:0,batchId:'',machines:[],specifications:[{type:'Kitchen Towel',dimensions:'45 × 65 cm',gsm:300,colour:'Blue check',fabric:'Cotton terry',design:'Check',borders:'Standard hem',branding:'None',packaging:'Bulk carton',quantity:2400,stitches:['1/4']}],materials:[],stages:['Weaving','Cutting','Stitching','Finishing','Quality Check','Packing'],quality:{inspected:0,approved:0,rework:0,rejected:0},dispatches:[],activity:[{date:'06 Dec 2026',message:'Illustrative enquiry recorded; not yet confirmed.'}]},
 {id:'FC-2026-007',recordType:'Forecast',status:null,customer:'Illustrative Regional Trader',contactPerson:'Illustrative contact',customerReference:'Q1 towel forecast',date:'2026-12-06',dueDate:'2027-01-20',productionModel:'Mixed Manufacturing',materialOwnership:'Mixed',qty:6000,completed:0,batchId:'',machines:[],specifications:[{type:'Bath Towel',dimensions:'70 × 140 cm',gsm:450,colour:'Assorted',fabric:'Cotton terry',design:'Solid',borders:'Standard hem',branding:'Woven label',packaging:'Assorted carton',quantity:6000,stitches:['1/2']}],materials:[],stages:['Weaving','Dyeing','Cutting','Stitching','Finishing','Quality Check','Packing'],quality:{inspected:0,approved:0,rework:0,rejected:0},dispatches:[],activity:[{date:'06 Dec 2026',message:'Illustrative forecast recorded; not a confirmed job order.'}]},
 {id:'DFT-2026-008',recordType:'Draft',status:null,customer:'Illustrative Export Trading',contactPerson:'Illustrative contact',customerReference:'Draft 008',date:'2026-12-06',dueDate:'2026-12-30',productionModel:'Customer-Supplied Processing',materialOwnership:'Customer-owned',qty:900,completed:0,batchId:'',machines:[],specifications:[{type:'Bath Sheet',dimensions:'90 × 180 cm',gsm:500,colour:'White',fabric:'Customer-supplied fabric',design:'Solid',borders:'Wide hem',branding:'Woven label',packaging:'Bulk carton',quantity:900,stitches:['3/4']}],materials:[{type:'Fabric rolls',description:'Illustrative customer-owned rolls',quantity:900,receivedQuantity:0,unit:'pieces',ownership:'Customer-owned',source:'Direct receipt against Job Order',availability:'Awaiting receipt',expectedReceiptDate:'2026-12-20'}],stages:['Cutting','Stitching','Finishing','Quality Check','Packing'],quality:{inspected:0,approved:0,rework:0,rejected:0},dispatches:[],activity:[{date:'06 Dec 2026',message:'Illustrative draft; not yet confirmed.'}]},
];
const initialReceipts = [
 {id:'MR-001',date:'2026-12-01',supplier:'ABC Textiles',job:'JO-2026-001',material:'Bath Towel - A1',bill:'DC-118',qty:2000,source:'Customer supplied'},
 {id:'MR-002',date:'2026-12-02',supplier:'ABC Textiles',job:'JO-2026-001',material:'Hand Towel - B2',bill:'DC-121',qty:1000,source:'Customer supplied'},
];
const productionEmployees = [
 {id:'E001',name:'Ramesh',machine:'M-01',jobId:'JO-2026-001',stage:'Fabric preparation',target:280,shift:'General',workingStatus:'Working',supervisorId:previewSupervisorId},
 {id:'E002',name:'Priya S',machine:'M-05',jobId:'JO-2026-001',stage:'Stitching',target:300,shift:'General',workingStatus:'Working',supervisorId:previewSupervisorId},
 {id:'E003',name:'Kavitha',machine:'M-03',jobId:'JO-2026-003',stage:'Cutting',target:250,shift:'Morning',workingStatus:'Working',supervisorId:previewSupervisorId},
 {id:'E004',name:'Selvi',machine:'M-04',jobId:'JO-2026-001',stage:'Stitching',target:300,shift:'General',workingStatus:'Working',supervisorId:previewSupervisorId},
 {id:'E005',name:'Meena',machine:'M-06',jobId:'JO-2026-004',stage:'Finishing',target:200,shift:'Evening',workingStatus:'On break',supervisorId:previewSupervisorId},
];
const initialProductionEntries = [
 {id:'PE-2026-001',employeeId:'E002',employeeName:'Priya S',machine:'M-05',jobId:'JO-2026-001',towelType:'Bath Towel',dimensions:'70 × 140 cm',stitch:'1/2',stage:'Stitching',date:'2026-12-06',reportType:'hourly',interval:'09:00–10:00',quantity:120,remarks:'Illustrative sample awaiting supervisor review.',status:'Pending',submittedAt:'2026-12-06T10:00:00',history:[{action:'Submitted',actor:'Priya S (E002)',at:'06 Dec 2026, 10:00'}]},
 {id:'PE-2026-002',employeeId:'E004',employeeName:'Selvi',machine:'M-04',jobId:'JO-2026-001',towelType:'Bath Towel',dimensions:'70 × 140 cm',stitch:'1/2',stage:'Stitching',date:'2026-12-06',reportType:'shift',interval:'General',quantity:360,remarks:'Illustrative approved sample.',status:'Approved',submittedAt:'2026-12-06T16:00:00',history:[{action:'Submitted',actor:'Selvi (E004)',at:'06 Dec 2026, 16:00'},{action:'Approved',actor:'Supervisor Demo',at:'06 Dec 2026, 16:20'}]},
 {id:'PE-2026-003',employeeId:'E005',employeeName:'Meena',machine:'M-06',jobId:'JO-2026-004',towelType:'Bath Towel',dimensions:'70 × 140 cm',stitch:'3/4',stage:'Finishing',date:'2026-12-06',reportType:'shift',interval:'Evening',quantity:88,remarks:'Illustrative returned sample.',status:'Returned',submittedAt:'2026-12-06T16:00:00',history:[{action:'Submitted',actor:'Meena (E005)',at:'06 Dec 2026, 16:00'},{action:'Returned',actor:'Supervisor Demo',at:'06 Dec 2026, 16:25',reason:'Please recheck the reported quantity against the shift tally.'}]},
 {id:'PE-2026-004',employeeId:'E002',employeeName:'Priya S',machine:'M-05',jobId:'JO-2026-001',towelType:'Bath Towel',dimensions:'70 × 140 cm',stitch:'1/2',stage:'Stitching',date:'2026-12-06',reportType:'half-hourly',interval:'10:00–10:30',quantity:76,remarks:'Illustrative approved portal sample.',status:'Approved',submittedAt:'2026-12-06T10:30:00',history:[{action:'Submitted',actor:'Priya S (E002)',at:'06 Dec 2026, 10:30'},{action:'Approved',actor:'Supervisor Demo',at:'06 Dec 2026, 10:45'}]},
 {id:'PE-2026-005',employeeId:'E002',employeeName:'Priya S',machine:'M-05',jobId:'JO-2026-001',towelType:'Hand Towel',dimensions:'40 × 60 cm',stitch:'1/2',stage:'Stitching',date:'2026-12-06',reportType:'half-hourly',interval:'10:30–11:00',quantity:31,remarks:'Illustrative returned portal sample.',status:'Returned',submittedAt:'2026-12-06T11:00:00',history:[{action:'Submitted',actor:'Priya S (E002)',at:'06 Dec 2026, 11:00'},{action:'Returned',actor:'Supervisor Demo',at:'06 Dec 2026, 11:10',reason:'Please verify the hand towel count before resubmitting.'}]},
];
const illustrativeHandoverQuantities={
 'JO-2026-001':[1200,1150,1080,1040,1020],
 'JO-2026-003':[2400,2380,2360,2320,2280,2250,2200],
 'JO-2026-004':[640,620],
};

function App(){
 const [role,setRole]=useState('Admin');
 const [page,setPage]=useState('dashboard');
 const [mobileNav,setMobileNav]=useState(false);
 const [employeeResubmissionId,setEmployeeResubmissionId]=useState('');
 const [machines,setMachines]=useState(initialMachines);
 const [selected,setSelected]=useState(5);
 const [detailTab,setDetailTab]=useState('Live Details');
 const [orders,setOrders]=useState(initialOrders);
 const [receipts,setReceipts]=useState(initialReceipts);
 const [productionEntries,setProductionEntries]=useState(initialProductionEntries);
 const [productivityRateConfig,setProductivityRateConfig]=useState(initialProductivityRateConfig);
 const [focusTimerSeconds,setFocusTimerSeconds]=useState(0);
 const [focusTimerRunning,setFocusTimerRunning]=useState(false);
 const [showOrder,setShowOrder]=useState(false);
 const [showReceipt,setShowReceipt]=useState(false);
 const [search,setSearch]=useState('');
 const [receiptForm,setReceiptForm]=useState({supplier:'',job:'',date:'',material:'',bill:'',qty:'',source:'Customer supplied'});
 const [toast,setToast]=useState('');
 const activeNavItems=role==='Admin'?navItems:role==='Employee'?employeeNavItems:supervisorNavItems;
 const previewEmployee=productionEmployees.find(employee=>employee.id===previewEmployeeId);
 const employeeEntries=productionEntries.filter(entry=>entry.employeeId===previewEmployeeId);
 const supervisedEmployees=productionEmployees.filter(employee=>employee.supervisorId===previewSupervisorId);
 const supervisedEmployeeIds=new Set(supervisedEmployees.map(employee=>employee.id));
 const supervisedEntries=productionEntries.filter(entry=>supervisedEmployeeIds.has(entry.employeeId));
 const getNextProductionEntryId=date=>nextProductionEntryId(productionEntries,date);
 const activeMachine=machines.find(m=>m.no===selected) || machines[0];
 const counts=useMemo(()=>machines.reduce((a,m)=>(a[m.status]=(a[m.status]||0)+1,a),{}),[machines]);
 useEffect(()=>{
  if(!focusTimerRunning)return undefined;
  const timer=window.setInterval(()=>setFocusTimerSeconds(seconds=>seconds+1),1000);
  return ()=>window.clearInterval(timer);
 },[focusTimerRunning]);
 const notify=msg=>{setToast(msg);window.setTimeout(()=>setToast(''),2500)};
 const go=key=>{setPage(key);setMobileNav(false);setShowOrder(false);setShowReceipt(false)};
 const changeRole=nextRole=>{
  setRole(nextRole);
  setMobileNav(false);
  setEmployeeResubmissionId('');
  setPage(nextRole==='Employee'?'employee-home':nextRole==='Supervisor'?'supervisor-dashboard':'dashboard');
 };
 const saveOrder=order=>{setOrders(current=>[order,...current]);setShowOrder(false);notify(`${order.id} saved in this prototype.`)};
 const saveProductionEntry=entry=>setProductionEntries(current=>[entry,...current.filter(item=>item.id!==entry.id)]);
 const saveEmployeePortalEntry=entry=>{saveProductionEntry(entry);setEmployeeResubmissionId('')};
 const beginEmployeeResubmission=entryId=>{setEmployeeResubmissionId(entryId);go('employee-production')};
 const reviewProductionEntry=(entryId,status,reason='')=>{
  const entry=productionEntries.find(item=>item.id===entryId);
  if(!entry||entry.status!=='Pending')return;
  const action={action:status,actor:'Supervisor Demo',at:new Date().toLocaleString('en-IN'),...(reason?{reason}: {})};
  setProductionEntries(current=>current.map(item=>item.id===entryId?{...item,status,reviewedBy:action.actor,reviewedAt:action.at,returnReason:reason,history:[...item.history,action]}:item));
  notify(`${entryId} ${status.toLowerCase()} in this prototype.`);
 };
 const updateOrder=(id,change,message)=>setOrders(current=>current.map(order=>{
  if(order.id!==id)return order;
  return {...order,...change,activity:[{date:'06 Dec 2026',message},...(order.activity||[])]};
 }));
 const updateOrderStatus=(id,status)=>{
  const current=orders.find(order=>order.id===id);
  if(!current||!allowedStatuses(current).includes(status))return;
  const resumeStatus=status==='On Hold'?current.status:current.status==='On Hold'?null:current.resumeStatus;
  updateOrder(id,{status,resumeStatus},`Status changed to ${status}.`);
 };
 const updateOrderMaterials=(id,materials)=>updateOrder(id,{materials:materials.map(material=>{
  const amounts=materialQuantities(material);
  return {...material,receivedQuantity:amounts.received,pendingQuantity:amounts.pending,availability:materialAvailability(material)};
 })},'Material received / available quantities updated (entered manually).');
 const confirmOrder=(id,batchId,expectedCompletionDate)=>{
  const order=orders.find(item=>item.id===id);
  if(!order)return null;
  if(!(expectedCompletionDate||order.dueDate)){notify('Add an expected completion date before confirming this record.');return null;}
  if(!(batchId||order.batchId||'').trim()){notify('Assign or generate a batch ID before confirming this record.');return null;}
  const materialIssues=materialConfirmationIssues(order.productionModel,order.materials||[]);
  if(materialIssues.length){notify(materialIssues[0]);return null;}
  const year=order.id.split('-')[1]||demoToday.slice(0,4);
  const sequence=orders.filter(item=>item.recordType==='Confirmed'&&item.id.startsWith(`JO-${year}-`)).reduce((max,item)=>Math.max(max,Number(item.id.split('-').pop())||0),0)+1;
  const jobOrderId=`JO-${year}-${String(sequence).padStart(3,'0')}`;
  const waiting=(order.materials||[]).some(material=>{
   const required=Number(material.requiredQuantity??material.quantity)||0;
   const received=Number(material.receivedQuantity)||0;
   return received<required;
  });
  const status=waiting?'Awaiting Material':'Ready for Production';
  updateOrder(id,{id:jobOrderId,recordType:'Confirmed',status,batchId:(batchId||order.batchId).trim(),dueDate:expectedCompletionDate||order.dueDate,plannedCompletionDate:order.plannedCompletionDate||expectedCompletionDate||order.dueDate},`Confirmed as ${jobOrderId} (${status}).`);
  return jobOrderId;
 };
 const updatePreConfirmationType=(id,recordType)=>updateOrder(id,{recordType,status:null},`Pre-confirmation stage changed to ${recordType}.`);
 const saveReceipt=e=>{e.preventDefault();setReceipts([{...receiptForm,id:`MR-${String(receipts.length+1).padStart(3,'0')}`,qty:Number(receiptForm.qty)},...receipts]);setShowReceipt(false);setReceiptForm({supplier:'',job:'',date:'',material:'',bill:'',qty:'',source:'Customer supplied'});notify('Material receipt saved in this prototype.')};
 const changeMachine=(field,value)=>setMachines(ms=>ms.map(m=>m.no===selected?{...m,[field]:value}:m));
 return <div className={`app ${role==='Employee'?'tailor-role':''}`}>
  <aside className={`sidebar ${mobileNav?'open':''}`}>
   <div className="brand"><span className="brand-icon">🧵</span><div><b>TOWEL<br/>PRO®</b><small>Garment &amp; Towel<br/>Manufacturing System</small></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
    <nav>{activeNavItems.map(([label,key,Icon])=><button key={key} className={page===key?'nav-link active':'nav-link'} onClick={()=>go(key)}><Icon size={18}/><span>{label}</span></button>)}</nav>
  </aside>
  {mobileNav&&<div className="scrim" onClick={()=>setMobileNav(false)}/>}
  <main className="main">
    <header className="topbar"><button className="menu-btn" onClick={()=>setMobileNav(true)}><Menu/></button><h1>{titles[page]||'TOWEL PRO'}</h1><div className="top-meta"><span><CalendarDays size={15}/> Sun, 06 Dec 2026</span><span>Shift: General</span><b className={page==='floor'?'live':'demo'}><i/> {page==='floor'?'Live':'Demo'}</b><label className="role-switcher"><span>Role preview</span><select aria-label="Role preview" value={role} onChange={event=>changeRole(event.target.value)}><option value="Admin">Admin</option><option value="Employee">Tailor</option><option value="Supervisor">Supervisor</option></select></label></div></header>
   <div className={`content ${role==='Employee'?'tailor-portal':''}`}>
     {role==='Admin'&&page==='dashboard'&&<Dashboard go={go} machines={machines} orders={orders} receipts={receipts}/>}
     {role==='Admin'&&page==='floor'&&<ProductionFloor machines={machines} setMachines={setMachines} selected={selected} setSelected={setSelected} active={activeMachine} counts={counts} detailTab={detailTab} setDetailTab={setDetailTab} notify={notify}/>}
     {role==='Admin'&&page==='orders'&&<Orders orders={orders} onAdd={()=>setShowOrder(true)} onUpdateStatus={updateOrderStatus} onUpdateType={updatePreConfirmationType} onConfirm={confirmOrder} onUpdateMaterials={updateOrderMaterials} onUpdateStages={(id,stages)=>updateOrder(id,{stages},'Production workflow stages updated.')}/>}
     {role==='Admin'&&page==='production'&&<ProductionEntry employees={productionEmployees} orders={orders} machines={machines} entries={productionEntries} onSave={saveProductionEntry} go={go} notify={notify}/>}
     {role==='Admin'&&page==='materials'&&<Materials receipts={receipts} search={search} setSearch={setSearch} onAdd={()=>setShowReceipt(true)}/>}
     {role==='Admin'&&page==='quality'&&<ProductionReview entries={productionEntries} onReview={reviewProductionEntry}/>}
     {role==='Admin'&&page==='piece'&&<PieceAnalysis rateConfig={productivityRateConfig} onSave={setProductivityRateConfig}/>}
     {role==='Admin'&&!['dashboard','floor','orders','production','materials','quality','piece'].includes(page)&&<ModulePlaceholder page={page}/>}
     {role==='Employee'&&page==='employee-home'&&<EmployeeHome employee={previewEmployee} orders={orders} machines={machines} entries={employeeEntries} rateConfig={productivityRateConfig} focusTimerSeconds={focusTimerSeconds} focusTimerRunning={focusTimerRunning} onToggleFocusTimer={()=>setFocusTimerRunning(running=>!running)} onResetFocusTimer={()=>{setFocusTimerRunning(false);setFocusTimerSeconds(0)}} go={go}/>}
     {role==='Employee'&&page==='employee-production'&&<EmployeePortalProductionEntry employee={previewEmployee} orders={orders} machines={machines} entries={employeeEntries} resubmissionId={employeeResubmissionId} getNextEntryId={getNextProductionEntryId} onSave={saveEmployeePortalEntry} onCancelResubmission={()=>setEmployeeResubmissionId('')} go={go} notify={notify}/>}
     {role==='Employee'&&page==='my-production'&&<MyProduction employee={previewEmployee} entries={employeeEntries} onResubmit={beginEmployeeResubmission}/>}
     {role==='Supervisor'&&page==='supervisor-dashboard'&&<SupervisorDashboard employees={supervisedEmployees} orders={orders} entries={supervisedEntries} go={go}/>}
     {role==='Supervisor'&&page==='employee-monitoring'&&<EmployeeMonitoring employees={supervisedEmployees} orders={orders} entries={supervisedEntries} rateConfig={productivityRateConfig}/>}
     {role==='Supervisor'&&page==='supervisor-approval'&&<ProductionReview entries={supervisedEntries} onReview={reviewProductionEntry} title="Production Approval" subtitle="Review submissions from employees assigned to Supervisor Demo."/>}
     {role==='Supervisor'&&page==='production-handover'&&<ProductionHandover orders={orders}/>}
   </div>
  </main>
  {showOrder&&<JobOrderWizard orders={orders} onSave={saveOrder} onClose={()=>setShowOrder(false)}/>}
  {showReceipt&&<Modal title="Record Material Receipt" onClose={()=>setShowReceipt(false)}><form onSubmit={saveReceipt} className="form-grid">
    <Field label="Supplier / customer"><input required value={receiptForm.supplier} onChange={e=>setReceiptForm({...receiptForm,supplier:e.target.value})}/></Field>
    <Field label="Related job order"><select required value={receiptForm.job} onChange={e=>setReceiptForm({...receiptForm,job:e.target.value})}><option value="">Select job order</option>{orders.map(o=><option key={o.id}>{o.id}</option>)}</select></Field>
    <Field label="Receipt date"><input type="date" required value={receiptForm.date} onChange={e=>setReceiptForm({...receiptForm,date:e.target.value})}/></Field>
    <Field label="Bill / challan number"><input value={receiptForm.bill} onChange={e=>setReceiptForm({...receiptForm,bill:e.target.value})}/></Field>
    <Field label="Towel type / material"><input required value={receiptForm.material} onChange={e=>setReceiptForm({...receiptForm,material:e.target.value})}/></Field>
    <Field label="Quantity received"><input type="number" min="1" required value={receiptForm.qty} onChange={e=>setReceiptForm({...receiptForm,qty:e.target.value})}/></Field>
    <Field label="Material source"><select value={receiptForm.source} onChange={e=>setReceiptForm({...receiptForm,source:e.target.value})}><option>Customer supplied</option><option>Factory purchased</option><option>Mixed supply</option></select></Field>
    <div className="form-actions"><button type="button" className="btn secondary" onClick={()=>setShowReceipt(false)}>Cancel</button><button className="btn primary"><Save size={16}/> Save Receipt</button></div>
   </form></Modal>}
  {toast&&<div className="toast">{toast}</div>}
 </div>
}

function Dashboard({go,machines,orders,receipts}){
 const operating=machines.filter(m=>m.status==='Operating').length;
 return <><PageHeading title="Factory Dashboard" sub="At-a-glance view of today's manufacturing operations." tag="Demo data"/>
  <div className="stats four"><Stat label="Active job orders" value={orders.length}/><Stat label="Machines running" value={`${operating} / ${machines.length}`}/><Stat label="Today's production" value="2,840"/><Stat label="QC pending" value="320"/></div>
  <div className="two-col"><Panel title="Production overview"><table><thead><tr><th>Shift</th><th>Target</th><th>Produced</th><th>Progress</th></tr></thead><tbody><tr><td>Morning</td><td>3,000</td><td>1,650</td><td>55%</td></tr><tr><td>Evening</td><td>3,000</td><td>1,190</td><td>40%</td></tr></tbody></table></Panel>
  <Panel title="Attention required"><div className="attention"><p><Wrench/> 2 machines awaiting repair</p><p><BadgeCheck/> 320 pieces pending QC</p><p><Package/> {receipts.length} material receipts recorded</p><p><Truck/> 500 pieces ready for dispatch</p></div></Panel></div>
  <div className="quick-links"><button className="btn secondary" onClick={()=>go('floor')}>Open Production Floor <ArrowUpRight size={15}/></button><button className="btn secondary" onClick={()=>go('orders')}>View Job Orders <ArrowUpRight size={15}/></button></div>
 </>
}
function ProductionFloor({machines,setMachines,selected,setSelected,active,counts,detailTab,setDetailTab,notify}){
 const [view,setView]=useState('layout');const [filter,setFilter]=useState('All');const [editing,setEditing]=useState(false);const [newName,setNewName]=useState(active.name);const [newTarget,setNewTarget]=useState(active.target);
 const visible=machines.filter(m=>filter==='All'||m.status===filter);
 const update=(patch)=>setMachines(ms=>ms.map(m=>m.no===selected?{...m,...patch}:m));
 return <><PageHeading title="Production Floor (Live)" sub="Live machine allocation and production monitoring." tag="Live"/>
  <div className="toolbar">
   <div className="segmented">{['All Machines','Floor Layout','Table View','Machine List'].map((v,i)=><button className={(i===0&&filter==='All'&&view==='layout')||(v==='Floor Layout'&&view==='layout'&&i===1)||(v==='Table View'&&view==='table')||(v==='Machine List'&&view==='list')?'selected':''} onClick={()=>{setView(i===2?'table':i===3?'list':'layout');setFilter('All')}} key={v}>{v}</button>)}</div>
   <div className="toolbar-right"><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Operating</option><option>Idle</option><option>Maintenance</option><option>Not Assigned</option></select></div>
  </div>
  <div className="floor-layout">
   <div className="floor-kpis">
    <MiniStat label="Total Machines" value={machines.length} icon="▣"/><MiniStat label="Operating" value={counts.Operating||0} tone="green" icon="▶"/><MiniStat label="Idle" value={counts.Idle||0} tone="amber" icon="Ⅱ"/><MiniStat label="Maintenance" value={counts.Maintenance||0} tone="red" icon="🔧"/><MiniStat label="Not Assigned" value={counts['Not Assigned']||0} tone="grey" icon="—"/><MiniStat label="Employees Present" value="20" icon="♟"/><MiniStat label="Today's Production" value="2,480 pcs" icon="▱"/><MiniStat label="Today's Target" value="3,000 pcs" icon="◎"/><MiniStat label="Target Achieved" value="83%" tone="green" icon="◔"/>
   </div>
   <div className="floor-center">
    {view==='layout'?<div className="machine-grid">{visible.map(m=><button key={m.no} onClick={()=>setSelected(m.no)} className={`machine ${m.status.toLowerCase().replace(' ','-')} ${selected===m.no?'chosen':''}`}><b className="machine-no">{m.no}</b><i/><span className="machine-data"><strong>{m.name==='—'?m.status:m.name}</strong><small>{m.status==='Operating'?`${m.qty} / ${m.target} · ${m.rate} pcs/hr`:m.status}</small></span></button>)}</div>:<div className="table-wrap"><table><thead><tr><th>Machine</th><th>Employee</th><th>Production</th><th>Target</th><th>Rate/hr</th><th>Status</th></tr></thead><tbody>{visible.map(m=><tr key={m.no} onClick={()=>setSelected(m.no)}><td>M-{String(m.no).padStart(2,'0')}</td><td>{m.name}</td><td>{m.qty}</td><td>{m.target}</td><td>{m.rate||'—'}</td><td><Status>{m.status}</Status></td></tr>)}</tbody></table></div>}
    <div className="legend"><span><i className="dot operating"/>Operating</span><span><i className="dot idle"/>Idle</span><span><i className="dot maintenance"/>Maintenance</span><span><i className="dot unassigned"/>Not assigned</span><small>Illustrative sample data</small></div>
   </div>
   <aside className="machine-detail"><h3>Machine Details · M-{String(active.no).padStart(2,'0')}</h3>
    <div className="tabs">{['Live Details','Work History','Maintenance'].map(t=><button className={detailTab===t?'active':''} onClick={()=>setDetailTab(t)} key={t}>{t}</button>)}</div>
    {detailTab==='Live Details'?<><div className="detail-card"><Line label="Employee" value={active.name}/><Line label="Machine" value={active.model}/><Line label="Job Order" value={active.job}/><Line label="Item" value={active.item}/></div><div className="detail-card"><Line label="Target" value={`${active.target} pcs`}/><Line label="Stitched" value={`${active.qty} pcs (${active.target?Math.round(active.qty/active.target*100):0}%)`}/><Line label="Rate" value={`${active.rate||'—'} pcs/hr`}/></div><div className="detail-card"><b>Today's Status</b><p><CircleDot/> {active.status==='Operating'?'Machine Running Normally':active.status}</p><p><CircleDot/> {active.status==='Operating'?'Production in Progress':'No active production'}</p><p><CircleDot/> {active.status==='Maintenance'?'Repair alert':'No Repair Alert'}</p></div></>:detailTab==='Work History'?<div className="detail-card"><b>Work History</b><Line label="Today's output" value={`${active.qty} pcs`}/><Line label="Target" value={`${active.target} pcs`}/><Line label="Job Order" value={active.job}/><small className="muted">Sample history; actual records will come from production entries.</small></div>:<div className="detail-card"><b>Maintenance History</b><Line label="Current status" value={active.status}/><Line label="Last service" value="18 Nov 2026"/><Line label="Next check" value="18 Dec 2026"/><small className="muted">Repair events will link to Repair &amp; Maintenance.</small></div>}
    <div className="detail-actions"><button className="btn primary" onClick={()=>{setNewName(active.name);setNewTarget(active.target);setEditing(true)}}>Change Employee / Target</button></div>
   </aside>
  </div>
  {editing&&<Modal title="Update Machine" onClose={()=>setEditing(false)}><div className="form-grid"><Field label="Assigned employee"><select value={newName} onChange={e=>setNewName(e.target.value)}>{['—','Ramesh','Kavitha','Selvi','Priya','Meena','Anitha','Divya','Latha','Kumar','Mani','Sangeetha','Vijaya','Nagaraj','Geetha','Revathi'].map(n=><option>{n}</option>)}</select></Field><Field label="Daily target"><input type="number" value={newTarget} onChange={e=>setNewTarget(e.target.value)}/></Field><div className="form-actions"><button className="btn primary" onClick={()=>{update({name:newName,target:Number(newTarget)});setEditing(false);notify('Machine assignment updated locally.')}}>Save changes</button></div></div></Modal>}
 </>
}
const productionModels=['Own Manufacturing','Customer-Supplied Processing','Mixed Manufacturing'];
const productionStatuses=['Awaiting Material','Ready for Production','In Production','Partially Completed','Completed','On Hold','Cancelled'];
const preConfirmationStatuses=['Draft','Enquiry','Forecast'];
const materialTypes=['Yarn / raw materials','Fabric rolls','Cut towel pieces','Almost-finished towels'];
const orderStages=['Weaving','Fabric preparation','Dyeing','Cutting','Stitching','Finishing','Quality Check','Packing'];
const stitchOptions=['1/2','1'];
const towelCustomer='ABC Textiles';
const demoToday='2026-12-06';

function defaultMaterialUnit(type){
 if(type==='Yarn / raw materials')return 'kg';
 if(type==='Fabric rolls')return 'rolls';
 return 'pieces';
}
function materialQuantities(material){
 const expected=Number(material.expectedQuantity??material.quantity)||0;
 const received=Number(material.receivedQuantity)||0;
 return {expected,received,pending:Math.max(0,expected-received)};
}
function materialAvailability(material){
 const {expected,received}=materialQuantities(material);
 return received>=expected?'Available':received>0?'Partially available':'Awaiting receipt';
}
function isCustomerOwned(material){return (material.ownership||'').toLowerCase().includes('customer');}
function isFactoryOwned(material){return (material.ownership||'').toLowerCase().includes('factory');}
function materialConfirmationIssues(model,materials){
 const required=materials.filter(material=>materialQuantities(material).expected>0);
 const issues=[];
 if(model==='Own Manufacturing'&&!required.some(material=>material.type==='Yarn / raw materials'))issues.push('Add a Yarn / raw materials requirement before confirming an Own Manufacturing order.');
 if(model==='Customer-Supplied Processing'&&!required.some(isCustomerOwned))issues.push('Add a Customer-Owned material requirement before confirming Customer-Supplied Processing.');
 if(model==='Mixed Manufacturing'){
  if(!required.some(isCustomerOwned))issues.push('Add a Customer-Owned material requirement for Mixed Manufacturing.');
  if(!required.some(isFactoryOwned))issues.push('Add a Factory-Owned material requirement for Mixed Manufacturing.');
 }
 if(model==='Customer-Supplied Processing'&&required.some(material=>isCustomerOwned(material)&&materialQuantities(material).pending>0&&!material.expectedReceiptDate))issues.push('Add an expected receipt date for pending customer-supplied material.');
 return issues;
}
function materialWarnings(materials){
 if(!materials.length)return ['No material requirements have been recorded.'];
 return materials.flatMap((material,index)=>{
  const warnings=[];
  if(!material.description?.trim())warnings.push(`Material ${index+1}: add a description.`);
  if(materialQuantities(material).pending>0&&!material.expectedReceiptDate)warnings.push(`Material ${index+1}: add an expected receipt / allocation date.`);
  return warnings;
 });
}
function generateBatchId(orders,date){
 const year=(date||demoToday).slice(0,4);
 const prefix=`B-${year}-`;
 const sequence=orders.filter(order=>(order.batchId||'').startsWith(prefix)).reduce((max,order)=>Math.max(max,Number(order.batchId.slice(prefix.length))||0),0)+1;
 return `${prefix}${String(sequence).padStart(3,'0')}`;
}
function specificationDimensions(line){
 if(line.length&&line.width)return `${line.length} × ${line.width} ${line.dimensionUnit||'cm'}`;
 return line.dimensions||'Not set';
}
function summarizeMaterialAmounts(materials,key){
 const totals=materials.reduce((result,material)=>{
  const {received,pending}=materialQuantities(material);
  const amount=key==='received'?received:pending;
  const unit=material.unit||'units';
  const group=`${material.type||'Material'} (${unit})`;
  result[group]=(result[group]||0)+amount;
  return result;
 },{});
 return Object.entries(totals).filter(([,amount])=>amount>0).map(([group,amount])=>`${group}: ${fmt(amount)}`).join(' · ')||'0';
}
function allowedStatuses(order){
 if(order.recordType!=='Confirmed')return [];
 const ready=order.materials.every(material=>materialQuantities(material).pending===0);
 switch(order.status){
  case 'Awaiting Material':return [...(ready?['Ready for Production']:[]),'On Hold','Cancelled'];
  case 'Ready for Production':return ['In Production','On Hold','Cancelled'];
  case 'In Production':return [...(order.completed>=order.qty?['Completed']:order.completed>0?['Partially Completed']:[]),'On Hold','Cancelled'];
  case 'Partially Completed':return [...(order.completed>=order.qty?['Completed']:['In Production']),'On Hold','Cancelled'];
  case 'On Hold':return order.resumeStatus?[order.resumeStatus,'Cancelled']:['Awaiting Material','Cancelled'];
  default:return [];
 }
}
function suggestedStages(model,materials=[]){
 const has=(type)=>materials.some(material=>material.type===type);
 if(model==='Own Manufacturing')return ['Weaving','Dyeing','Fabric preparation','Cutting','Stitching','Finishing','Quality Check','Packing'];
 const stages=[];
 const factoryYarn=materials.some(material=>material.type==='Yarn / raw materials'&&material.ownership.toLowerCase()==='factory-owned');
 if(model==='Mixed Manufacturing'&&factoryYarn)stages.push('Weaving','Dyeing');
 if(has('Fabric rolls'))stages.push('Fabric preparation','Cutting','Stitching');
 else if(has('Cut towel pieces'))stages.push('Stitching');
 else if(!has('Almost-finished towels'))stages.push('Fabric preparation','Cutting','Stitching');
 if(has('Yarn / raw materials')&&model==='Customer-Supplied Processing'&&!has('Fabric rolls')&&!has('Cut towel pieces'))stages.push('Cutting','Stitching');
 stages.push('Finishing','Quality Check','Packing');
 return stages;
}
function daysFromDemoToday(date){
 if(!date)return null;
 return Math.round((new Date(`${date}T00:00:00`)-new Date(`${demoToday}T00:00:00`))/86400000);
}
function displayDate(date){
 if(!date)return 'Not set';
 return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
}
function orderStatusText(order){return order.recordType==='Confirmed'?order.status:order.recordType;}
function OrderStatusBadge({order}){
 const label=orderStatusText(order)||'Draft';
 const statusClass=label.toLowerCase().replace(/[^a-z0-9]+/g,'-');
 return <span className={`order-status status-${statusClass}`}>{label}{order.recordType!=='Confirmed'&&<small>Pre-confirmation</small>}</span>;
}
function OrderKpi({label,value,Icon,tone}){
 return <div className="order-kpi"><span className={`order-kpi-icon ${tone}`}><Icon size={18}/></span><div><small>{label}</small><strong>{value}</strong></div></div>;
}
function Orders({orders,onAdd,onUpdateStatus,onUpdateType,onConfirm,onUpdateMaterials,onUpdateStages}){
 const [search,setSearch]=useState('');
 const [modelFilter,setModelFilter]=useState('All');
 const [statusFilter,setStatusFilter]=useState('All');
 const [dueFilter,setDueFilter]=useState('All');
 const [selectedId,setSelectedId]=useState(null);
 const selectedOrder=orders.find(order=>order.id===selectedId);
 const activeOrders=orders.filter(order=>order.recordType==='Confirmed'&&!['Completed','Cancelled'].includes(order.status));
 const dueSoon=activeOrders.filter(order=>{const days=daysFromDemoToday(order.dueDate);return days!==null&&days>=0&&days<=7;});
 const readyForProduction=activeOrders.filter(order=>order.status==='Ready for Production').length;
 const inProduction=activeOrders.filter(order=>order.status==='In Production').length;
 const completedOrders=orders.filter(order=>order.recordType==='Confirmed'&&order.status==='Completed').length;
 const partiallyCompleted=orders.filter(order=>order.recordType==='Confirmed'&&order.status==='Partially Completed').length;
 const confirmSelectedOrder=(id,batchId,expectedCompletionDate)=>{const jobOrderId=onConfirm(id,batchId,expectedCompletionDate);if(jobOrderId)setSelectedId(jobOrderId);};
 const visible=orders.filter(order=>{
  const searchMatch=`${order.id} ${order.customer}`.toLowerCase().includes(search.trim().toLowerCase());
  const modelMatch=modelFilter==='All'||order.productionModel===modelFilter;
  const statusMatch=statusFilter==='All'||(statusFilter==='Pre-confirmation'?order.recordType!=='Confirmed':preConfirmationStatuses.includes(statusFilter)?order.recordType===statusFilter:order.status===statusFilter);
  const days=daysFromDemoToday(order.dueDate);
  const dueMatch=dueFilter==='All'||(dueFilter==='Overdue'&&days!==null&&days<0)||(dueFilter==='Next 7 days'&&days!==null&&days>=0&&days<=7)||(dueFilter==='Next 30 days'&&days!==null&&days>=0&&days<=30)||(dueFilter==='No due date'&&!order.dueDate);
  return searchMatch&&modelMatch&&statusMatch&&dueMatch;
 });
 if(selectedOrder)return <JobOrderDetails order={selectedOrder} onBack={()=>setSelectedId(null)} onUpdateStatus={onUpdateStatus} onUpdateType={onUpdateType} onConfirm={confirmSelectedOrder} onUpdateMaterials={onUpdateMaterials} onUpdateStages={onUpdateStages} onGenerateBatchId={date=>generateBatchId(orders,date)}/>;
 return <>
  <div className="order-page-header"><p>Manage customer drafts, confirmed orders and production deadlines.</p><button className="btn primary" onClick={onAdd}><Plus size={16}/> Create Job Order</button></div>
  <div className="order-kpis">
   <OrderKpi label="Active orders" value={activeOrders.length} Icon={ClipboardList} tone="blue"/>
   <OrderKpi label="Awaiting materials" value={activeOrders.filter(order=>order.status==='Awaiting Material').length} Icon={Package} tone="amber"/>
   <OrderKpi label="Ready for production" value={readyForProduction} Icon={PackageCheck} tone="blue"/>
   <OrderKpi label="In production" value={inProduction} Icon={Factory} tone="green"/>
   <OrderKpi label="Completed" value={completedOrders} Icon={CheckCircle2} tone="green"/>
   <OrderKpi label="Partially completed" value={partiallyCompleted} Icon={CircleDot} tone="amber"/>
   <OrderKpi label="Deadlines in 7 days" value={dueSoon.length} Icon={CalendarClock} tone="red"/>
  </div>
  <small className="active-orders-definition">Active orders are confirmed orders not yet completed or cancelled; On Hold orders remain active.</small>
  <div className="order-filters">
   <div className="search"><Search size={16}/><input aria-label="Search job orders" placeholder="Search order ID or business customer..." value={search} onChange={event=>setSearch(event.target.value)}/></div>
   <select aria-label="Filter by production model" value={modelFilter} onChange={event=>setModelFilter(event.target.value)}><option>All</option>{productionModels.map(model=><option key={model}>{model}</option>)}</select>
   <select aria-label="Filter by order status" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}>
    <option>All</option><optgroup label="Pre-confirmation"><option>Pre-confirmation</option>{preConfirmationStatuses.map(status=><option key={status}>{status}</option>)}</optgroup><optgroup label="Confirmed production statuses">{productionStatuses.map(status=><option key={status}>{status}</option>)}</optgroup>
   </select>
   <select aria-label="Filter by due date" value={dueFilter} onChange={event=>setDueFilter(event.target.value)}><option>All</option><option>Overdue</option><option>Next 7 days</option><option>Next 30 days</option><option>No due date</option></select>
  </div>
  <div className="order-list-heading"><div><h3>Order register</h3><span>{visible.length} of {orders.length} records · all customer details are illustrative</span></div></div>
  {visible.length?<div className="table-wrap order-table-wrap"><table className="order-table"><thead><tr><th>Job order / customer</th><th>Production model</th><th>Quantity / progress</th><th>Deadline</th><th>Status / action</th></tr></thead><tbody>
   {visible.map(order=>{
    const progress=order.qty?Math.min(100,Math.round((order.completed||0)/order.qty*100)):0;
    const dueDays=daysFromDemoToday(order.dueDate);
    return <tr key={order.id}>
     <td><button className="order-id-link" onClick={()=>setSelectedId(order.id)}>{order.id}<ArrowUpRight size={14}/></button><b className="order-customer">{order.customer}</b><small className="order-reference">Ref: {order.customerReference||'—'} · {order.specifications.length} spec{order.specifications.length===1?'':'s'}</small></td>
     <td>{order.productionModel}</td>
     <td><b>{fmt(order.qty)} pcs</b><div className="order-progress"><span><i style={{width:`${progress}%`}}/></span><small>{fmt(order.completed||0)} produced · {progress}%</small></div></td>
     <td><b className={dueDays!==null&&dueDays<0&&order.recordType==='Confirmed'&&!['Completed','Cancelled'].includes(order.status)?'overdue-date':''}>{displayDate(order.dueDate)}</b>{dueDays!==null&&dueDays>=0&&dueDays<=7&&order.recordType==='Confirmed'&&<small className="due-soon-label">Due soon</small>}</td>
     <td className="order-status-action"><OrderStatusBadge order={order}/><button className="text-button" onClick={()=>setSelectedId(order.id)}>Details <ArrowUpRight size={13}/></button></td>
    </tr>;
   })}
  </tbody></table></div>:<div className="order-empty"><ClipboardList size={28}/><b>No job orders match these filters</b><span>Try changing a filter or search term.</span></div>}
 </>
}

function JobOrderWizard({orders,onSave,onClose}){
 const [step,setStep]=useState(0);
 const [error,setError]=useState('');
 const [draft,setDraft]=useState(()=>({
  customer:towelCustomer,contactPerson:'',customerReference:'',recordType:'Draft',orderDate:demoToday,dueDate:'',plannedCompletionDate:'',
  productionModel:'Own Manufacturing',machineAssignments:'',batchId:'',
  specifications:[{lineId:1,type:'Bath Towel',length:'',width:'',dimensionUnit:'cm',gsm:'',colour:'',fabric:'',design:'',borders:'',branding:'',packaging:'',stitches:['1/2'],quantity:''}],
  materials:[],
 }));
 const patch=change=>setDraft(current=>({...current,...change}));
 const updateSpecification=(lineId,key,value)=>setDraft(current=>({...current,specifications:current.specifications.map(line=>line.lineId===lineId?{...line,[key]:value}:line)}));
 const updateMaterial=(lineId,key,value)=>setDraft(current=>({...current,materials:current.materials.map(line=>line.lineId===lineId?{...line,[key]:value,...(key==='type'?{unit:defaultMaterialUnit(value)}:{})}:line)}));
 const addSpecification=()=>setDraft(current=>({...current,specifications:[...current.specifications,{lineId:Math.max(0,...current.specifications.map(line=>line.lineId))+1,type:'Bath Towel',length:'',width:'',dimensionUnit:'cm',gsm:'',colour:'',fabric:'',design:'',borders:'',branding:'',packaging:'',stitches:['1/2'],quantity:''}]}));
 const addMaterial=()=>setDraft(current=>({...current,materials:[...current.materials,{lineId:Math.max(0,...current.materials.map(line=>line.lineId))+1,type:'Yarn / raw materials',description:'',quantity:'',receivedQuantity:'0',unit:defaultMaterialUnit('Yarn / raw materials'),ownership:current.productionModel==='Customer-Supplied Processing'?'Customer-Owned':'Factory-Owned',source:current.productionModel==='Customer-Supplied Processing'?'Direct receipt against Job Order':'Allocate from Existing Inventory',expectedReceiptDate:''}]}));
 const plannedQuantity=draft.specifications.reduce((total,line)=>total+(Number(line.quantity)||0),0);
 const validateStep=()=>{
  if(step===0&&!draft.orderDate)return 'Enter the job order date to continue.';
  if(step===1&&draft.specifications.some(line=>!line.type||Number(line.length)<=0||Number(line.width)<=0||Number(line.quantity)<=0||!line.stitches?.length))return 'Enter a towel type, positive dimensions, a supported stitch measurement and a quantity greater than zero for every specification.';
  if(step===3&&draft.materials.some(line=>!line.quantity||Number(line.quantity)<=0))return 'Enter an expected quantity greater than zero for each material requirement, or remove that line.';
  return '';
 };
 const next=()=>{
  const validation=validateStep();
  if(validation){setError(validation);return;}
  setError('');
  setStep(current=>Math.min(5,current+1));
 };
 const save=recordType=>{
  if(recordType==='Confirmed'&&!draft.dueDate){
   setError('An expected completion date is required before confirming.');
   setStep(0);
   return;
  }
  if(recordType==='Confirmed'&&!draft.plannedCompletionDate){
   setError('A planned completion date is required before confirming.');
   setStep(4);
   return;
  }
  if(recordType==='Confirmed'&&!draft.batchId.trim()){
   setError('Assign or generate a batch ID before confirming.');
   setStep(4);
   return;
  }
  const materials=draft.materials.map(({lineId,...line})=>{
   const quantity=Number(line.quantity)||0;
   const receivedQuantity=Number(line.receivedQuantity)||0;
   return {...line,quantity,expectedQuantity:quantity,receivedQuantity,pendingQuantity:Math.max(0,quantity-receivedQuantity),availability:materialAvailability({...line,quantity,receivedQuantity})};
  });
  if(recordType==='Confirmed'){
   const issue=materialConfirmationIssues(draft.productionModel,materials)[0];
   if(issue){setError(issue);setStep(3);return;}
  }
  const year=(draft.orderDate||demoToday).slice(0,4);
  const prefix=recordType==='Confirmed'?'JO':recordType==='Enquiry'?'ENQ':recordType==='Forecast'?'FC':'DFT';
  const sequence=orders.filter(order=>order.id.startsWith(`${prefix}-${year}-`)).reduce((max,order)=>Math.max(max,Number(order.id.split('-').pop())||0),0)+1;
  const id=`${prefix}-${year}-${String(sequence).padStart(3,'0')}`;
  const status=recordType!=='Confirmed'?null:materials.some(line=>materialQuantities(line).pending>0)?'Awaiting Material':'Ready for Production';
  const owners=[...new Set(materials.map(line=>line.ownership))];
  const order={
   id,...draft,customer:towelCustomer,recordType,materials,stages:suggestedStages(draft.productionModel,materials),materialOwnership:owners.length>1?'Mixed':owners[0]||'Not specified',qty:plannedQuantity,plannedQuantity,completed:0,status,
   date:draft.orderDate,expectedCompletionDate:draft.dueDate,machines:draft.machineAssignments.split(',').map(machine=>machine.trim()).filter(Boolean),
   specifications:draft.specifications.map(({lineId,...line})=>({...line,dimensions:specificationDimensions(line),gsm:Number(line.gsm)||0,quantity:Number(line.quantity)})),
   activity:[{date:displayDate(draft.orderDate),message:recordType==='Confirmed'?`Job order created as ${status}.`:`${recordType} record saved; it is not a confirmed job order.`}],
   quality:{inspected:0,approved:0,rework:0,rejected:0},dispatches:[],
  };
  onSave(order);
 };
 const steps=[['Customer details',UserRound],['Towel specifications',FileText],['Production model',Factory],['Materials',Package],['Production plan',Workflow],['Review & save',ClipboardCheck]];
 return <Modal title="Create Job Order" onClose={onClose} wide wizard>
  <div className="wizard-progress" aria-label="Job order creation steps">
   {steps.map(([label,Icon],index)=><div className={`wizard-step ${index===step?'current':''} ${index<step?'complete':''}`} key={label}><span>{index<step?<CheckCircle2 size={16}/>:<Icon size={16}/>}</span><small>{label}</small></div>)}
  </div>
  <div className="wizard-content">
   {step===0&&<section className="wizard-section"><div className="wizard-intro"><h3>Customer / party details</h3><p>Create this job order for ABC Textiles and record its order reference.</p></div>
    <div className="wizard-form-grid">
     <Field label="Customer"><input autoFocus readOnly value={towelCustomer}/></Field>
     <Field label="Contact person"><input value={draft.contactPerson} onChange={event=>patch({contactPerson:event.target.value})} placeholder="Customer contact"/></Field>
     <Field label="Customer reference number"><input value={draft.customerReference} onChange={event=>patch({customerReference:event.target.value})} placeholder="Customer order / enquiry reference"/></Field>
     <Field label="Job order date *"><input type="date" value={draft.orderDate} onChange={event=>patch({orderDate:event.target.value})}/></Field>
     <Field label={draft.recordType==='Draft'?'Provisional completion date (optional)':'Tentative completion date (optional)'}><input type="date" value={draft.dueDate} onChange={event=>patch({dueDate:event.target.value,plannedCompletionDate:draft.plannedCompletionDate||event.target.value})}/></Field>
     <Field label="Pre-confirmation record type"><select value={draft.recordType} onChange={event=>patch({recordType:event.target.value})}>{preConfirmationStatuses.map(status=><option key={status}>{status}</option>)}</select></Field>
    </div>
    <div className="wizard-hint"><FileText size={17}/><span><b>Drafts and enquiries are pre-confirmation records.</b> Confirmation moves the record into a separate production lifecycle; the confirmed job order receives a JO number.</span></div>
   </section>}
   {step===1&&<section className="wizard-section"><div className="wizard-intro"><h3>Towel specifications</h3><p>Add a separate line for every towel specification included in this customer order.</p></div>
    {draft.specifications.map((line,index)=><div className="specification-editor" key={line.lineId}>
     <div className="editor-heading"><b>Specification {index+1}</b>{draft.specifications.length>1&&<button className="text-button danger-text" onClick={()=>patch({specifications:draft.specifications.filter(item=>item.lineId!==line.lineId)})}><Trash2 size={14}/> Remove</button>}</div>
     <div className="wizard-form-grid three">
      <Field label="Towel type *"><select value={line.type} onChange={event=>updateSpecification(line.lineId,'type',event.target.value)}>{['Bath Towel','Hand Towel','Face Towel','Kitchen Towel','Bath Sheet','Other'].map(type=><option key={type}>{type}</option>)}</select></Field>
      <Field label="Length *"><input type="number" min="0.01" step="any" value={line.length} onChange={event=>updateSpecification(line.lineId,'length',event.target.value)} placeholder="Length"/></Field>
      <Field label="Width *"><input type="number" min="0.01" step="any" value={line.width} onChange={event=>updateSpecification(line.lineId,'width',event.target.value)} placeholder="Width"/></Field>
      <Field label="Measurement unit"><select value={line.dimensionUnit} onChange={event=>updateSpecification(line.lineId,'dimensionUnit',event.target.value)}>{['mm','cm','m','in'].map(unit=><option key={unit}>{unit}</option>)}</select></Field>
      <Field label="Planned quantity *"><input type="number" min="1" value={line.quantity} onChange={event=>updateSpecification(line.lineId,'quantity',event.target.value)} placeholder="Pieces"/></Field>
      <Field label="GSM"><input type="number" min="0" value={line.gsm} onChange={event=>updateSpecification(line.lineId,'gsm',event.target.value)} placeholder="e.g. 450"/></Field>
      <Field label="Colour"><input value={line.colour} onChange={event=>updateSpecification(line.lineId,'colour',event.target.value)} placeholder="Colour / colourway"/></Field>
     </div>
     <div className="stitch-options"><b>Stitch measurement *</b>{stitchOptions.map(stitch=><label key={stitch}><input type="radio" name={`stitch-${line.lineId}`} checked={line.stitches[0]===stitch} onChange={()=>updateSpecification(line.lineId,'stitches',[stitch])}/><span>{stitchMeasurementLabel(stitch)}</span></label>)}</div>
     <details className="advanced-spec"><summary>Fabric, design & finishing requirements</summary><div className="wizard-form-grid three">
      <Field label="Fabric / weave"><input value={line.fabric} onChange={event=>updateSpecification(line.lineId,'fabric',event.target.value)} placeholder="e.g. cotton terry"/></Field>
      <Field label="Design"><input value={line.design} onChange={event=>updateSpecification(line.lineId,'design',event.target.value)} placeholder="Solid, stripe, jacquard..."/></Field>
      <Field label="Borders / edge"><input value={line.borders} onChange={event=>updateSpecification(line.lineId,'borders',event.target.value)} placeholder="Dobby, fringe, hem..."/></Field>
      <Field label="Branding"><input value={line.branding} onChange={event=>updateSpecification(line.lineId,'branding',event.target.value)} placeholder="Label, embroidery, none..."/></Field>
      <Field label="Packaging"><input value={line.packaging} onChange={event=>updateSpecification(line.lineId,'packaging',event.target.value)} placeholder="Individual, set, bulk..."/></Field>
     </div></details>
    </div>)}
    <button className="btn secondary add-line-btn" onClick={addSpecification}><PlusCircle size={16}/> Add towel specification</button>
   </section>}
   {step===2&&<section className="wizard-section"><div className="wizard-intro"><h3>Production model</h3><p>Select the manufacturing arrangement. Material ownership and sourcing are recorded separately for each input.</p></div>
    <div className="choice-block"><b>Production model</b><div className="choice-grid">{productionModels.map(model=><label className={`choice-card ${draft.productionModel===model?'selected':''}`} key={model}><input type="radio" name="productionModel" checked={draft.productionModel===model} onChange={()=>patch({productionModel:model})}/><span><b>{model}</b><small>{model==='Own Manufacturing'?'Factory manages the route from raw materials to finished towels.':model==='Customer-Supplied Processing'?'Customer supplies semi-finished material; select only the remaining processes.':'Factory-owned and customer-owned inputs are combined.'}</small></span></label>)}</div></div>
    <div className="wizard-hint"><Workflow size={17}/><span>Production stages are derived from the production model and material requirements, then managed through the authorised Admin and Supervisor workflows.</span></div>
   </section>}
   {step===3&&<section className="wizard-section"><div className="wizard-intro"><h3>Material requirements</h3><p>Set ownership and sourcing per line. Entered quantities are illustrative and are not checked against or reserved from inventory.</p></div>
    <div className="material-editor-heading"><div><b>Required materials</b><small>Yarn/raw materials, fabric rolls, cut towel pieces or almost-finished towels.</small></div><button className="btn secondary" onClick={addMaterial}><Plus size={15}/> Add material</button></div>
    {draft.materials.length===0&&<div className="empty-materials">No material requirements added. Add materials needed for this job, or continue if none are applicable.</div>}
    {draft.materials.map((line,index)=>{const expected=Number(line.quantity)||0;const received=Number(line.receivedQuantity)||0;return <div className="material-editor" key={line.lineId}>
     <div className="editor-heading"><b>Material {index+1}</b><button className="text-button danger-text" onClick={()=>patch({materials:draft.materials.filter(item=>item.lineId!==line.lineId)})}><Trash2 size={14}/> Remove</button></div>
     <div className="wizard-form-grid three">
      <Field label="Input type"><select value={line.type} onChange={event=>updateMaterial(line.lineId,'type',event.target.value)}>{materialTypes.map(type=><option key={type}>{type}</option>)}</select></Field>
      <Field label="Description"><input value={line.description} onChange={event=>updateMaterial(line.lineId,'description',event.target.value)} placeholder="Specification, colour or reference"/></Field>
      <Field label="Ownership"><select value={line.ownership} onChange={event=>updateMaterial(line.lineId,'ownership',event.target.value)}>{['Customer-Owned','Factory-Owned'].map(owner=><option key={owner}>{owner}</option>)}</select></Field>
      <Field label="Material sourcing"><select value={line.source} onChange={event=>updateMaterial(line.lineId,'source',event.target.value)}><option>Direct receipt against Job Order</option><option>Allocate from Existing Inventory</option></select></Field>
      <Field label="Expected quantity"><div className="quantity-unit"><input type="number" min="1" value={line.quantity} onChange={event=>updateMaterial(line.lineId,'quantity',event.target.value)} placeholder="Amount"/><select aria-label="Unit" value={line.unit} onChange={event=>updateMaterial(line.lineId,'unit',event.target.value)}>{['kg','rolls','pieces','sets'].map(unit=><option key={unit}>{unit}</option>)}</select></div></Field>
      <Field label={line.source==='Direct receipt against Job Order'?'Received quantity':'Available quantity in inventory'}><div className="quantity-unit"><input type="number" min="0" value={line.receivedQuantity} onChange={event=>updateMaterial(line.lineId,'receivedQuantity',event.target.value)} placeholder="Known amount"/><span className="unit-suffix">{line.unit}</span></div></Field>
      {expected>received&&<Field label="Expected receipt / allocation date"><input type="date" value={line.expectedReceiptDate} onChange={event=>updateMaterial(line.lineId,'expectedReceiptDate',event.target.value)}/></Field>}
      <div className="material-pending"><span>Pending</span><b>{fmt(Math.max(0,expected-received))} {line.unit}</b><small>{materialAvailability(line)}</small></div>
     </div>
    </div>})}
    <div className="wizard-hint"><Package size={17}/><span>{draft.productionModel==='Own Manufacturing'?'Add at least one Yarn / raw materials requirement before confirmation.':draft.productionModel==='Customer-Supplied Processing'?'Add a Customer-Owned input; if it is still pending, record its expected receipt date.':'Record both Customer-Owned and Factory-Owned inputs before confirming this mixed order.'} For “Existing Inventory”, quantities are user-entered examples only; stock is not verified, allocated or reserved.</span></div>
   </section>}
   {step===4&&<section className="wizard-section"><div className="wizard-intro"><h3>Production planning</h3><p>Set the schedule, machine allocation and batch information for this order.</p></div>
    <div className="plan-summary"><span><Layers size={18}/></span><div><small>Total planned quantity</small><b>{fmt(plannedQuantity)} pieces</b></div><small>Based on specification lines</small></div>
    <div className="wizard-form-grid">
     <Field label="Planned completion date (required to confirm)"><input type="date" value={draft.plannedCompletionDate} onChange={event=>patch({plannedCompletionDate:event.target.value,dueDate:draft.dueDate||event.target.value})}/></Field>
     <Field label="Machine assignments (optional)"><input value={draft.machineAssignments} onChange={event=>patch({machineAssignments:event.target.value})} placeholder="e.g. M-05, M-06"/></Field>
     <Field label="Batch ID (required to confirm)"><div className="batch-id-control"><input value={draft.batchId} onChange={event=>patch({batchId:event.target.value})} placeholder="Enter or generate a batch ID"/><button type="button" className="btn secondary" onClick={()=>patch({batchId:generateBatchId(orders,draft.orderDate)})}>Generate</button></div></Field>
    </div>
   </section>}
   {step===5&&<JobOrderReview draft={draft} plannedQuantity={plannedQuantity}/>}
  </div>
  <div className="wizard-footer">
   <span className="wizard-error" role="alert">{error}</span>
   <div className="wizard-actions"><button className="btn secondary" onClick={step===0?onClose:()=>{setError('');setStep(current=>current-1)}}>{step===0?'Cancel':<><ChevronLeft size={16}/> Back</>}</button>{step<5?<button className="btn primary" onClick={next}>Continue <ChevronRight size={16}/></button>:<>{draft.recordType!=='Draft'&&<button className="btn secondary" onClick={()=>save(draft.recordType)}>Save as {draft.recordType}</button>}<button className="btn secondary" onClick={()=>save('Draft')}>Save as Draft</button><button className="btn primary" onClick={()=>save('Confirmed')}><Save size={16}/> Confirm Job Order</button></>}</div>
  </div>
 </Modal>;
}

function JobOrderReview({draft,plannedQuantity}){
 const materialLines=draft.materials;
 const ownerships=[...new Set(materialLines.map(line=>line.ownership))];
 const warnings=[...materialWarnings(materialLines),...materialConfirmationIssues(draft.productionModel,materialLines).map(issue=>`Confirmation check: ${issue}`)];
 return <section className="wizard-section review-section"><div className="wizard-intro"><h3>Review before saving</h3><p>Check the customer order details and planned inputs. All values remain local to this browser session.</p></div>
  <div className="review-grid">
   <Panel title="Customer / party"><Line label="Customer" value={draft.customer}/><Line label="Contact person" value={draft.contactPerson||'—'}/><Line label="Customer reference" value={draft.customerReference||'—'}/><Line label="Job order date" value={displayDate(draft.orderDate)}/><Line label="Completion date" value={displayDate(draft.dueDate)}/></Panel>
   <Panel title="Production plan"><Line label="Record type" value={draft.recordType==='Draft'?'Draft · pre-confirmation':`${draft.recordType} · pre-confirmation`}/><Line label="Production model" value={draft.productionModel}/><Line label="Planned quantity" value={`${fmt(plannedQuantity)} pieces`}/><Line label="Planned completion" value={displayDate(draft.plannedCompletionDate)}/><Line label="Machines" value={draft.machineAssignments||'Not assigned'}/><Line label="Batch" value={draft.batchId||'Not assigned'}/></Panel>
  </div>
  <Panel title={`Towel specifications (${draft.specifications.length})`}><div className="review-spec-list">{draft.specifications.map((line,index)=><div key={line.lineId}><b>{index+1}. {line.type} · {specificationDimensions(line)}</b><span>{fmt(line.quantity)} pcs · {line.gsm||'GSM not set'} GSM · {line.colour||'Colour not set'} · {line.fabric||'Fabric not set'}</span><small>{[line.design,line.borders,line.branding,line.packaging].filter(Boolean).join(' · ')||'No additional finishing details'}</small><small>Stitching: {line.stitches.length?line.stitches.map(stitchMeasurementLabel).join(', '):'Not specified'}</small></div>)}</div></Panel>
  <Panel title={`Material requirements (${materialLines.length})`}>{materialLines.length?<div className="review-material-list">{materialLines.map((line,index)=>{const amounts=materialQuantities(line);return <div key={line.lineId}><span><b>{line.type}</b><small>{line.description||'Description not entered'}</small></span><span>{fmt(amounts.expected)} {line.unit} required</span><OwnerBadge owner={line.ownership}/><span>{line.source}</span><span>{fmt(amounts.received)} received / available · {fmt(amounts.pending)} pending{line.expectedReceiptDate?` · ETA ${displayDate(line.expectedReceiptDate)}`:''}</span></div>})}</div>:<p className="muted">No material requirements recorded.</p>}<Line label="Material ownership summary" value={ownerships.length>1?'Mixed':ownerships[0]||'Not specified'}/>{warnings.length>0&&<div className="material-warning-list" role="status"><b>Material information to review</b>{warnings.map((warning,index)=><span key={index}>{warning}</span>)}</div>}</Panel>
 </section>;
}

function OwnerBadge({owner}){
 const normalized=(owner||'').toLowerCase();
 const type=normalized.includes('customer')?'customer':normalized==='mixed'?'mixed':'factory';
 return <span className={`owner-badge owner-${type}`}>{owner||'Not specified'}</span>;
}

function JobOrderDetails({order,onBack,onUpdateStatus,onUpdateType,onConfirm,onUpdateMaterials,onUpdateStages,onGenerateBatchId}){
 const [tab,setTab]=useState('Overview');
 const [stageError,setStageError]=useState('');
 const [receivedDraft,setReceivedDraft]=useState({});
 const [expectedDateDraft,setExpectedDateDraft]=useState({});
 const [batchIdDraft,setBatchIdDraft]=useState(order.batchId||'');
 const [completionDateDraft,setCompletionDateDraft]=useState(order.dueDate||'');
 const [materialFormOpen,setMaterialFormOpen]=useState(false);
 const [materialFormError,setMaterialFormError]=useState('');
 const [materialDraft,setMaterialDraft]=useState(()=>{const type=order.productionModel==='Own Manufacturing'?'Yarn / raw materials':'Fabric rolls';return {type,description:'',quantity:'',receivedQuantity:'0',unit:defaultMaterialUnit(type),ownership:order.productionModel==='Customer-Supplied Processing'?'Customer-Owned':'Factory-Owned',source:order.productionModel==='Customer-Supplied Processing'?'Direct receipt against Job Order':'Allocate from Existing Inventory',expectedReceiptDate:''}});
 const tabs=[['Overview',FileText],['Specifications',ClipboardList],['Materials',Package],['Production Workflow',Workflow],['Quality',BadgeCheck],['Dispatch',Truck],['Activity History',History]];
 const progress=order.qty?Math.min(100,Math.round((order.completed||0)/order.qty*100)):0;
 const quality=order.quality||{inspected:0,approved:0,rework:0,rejected:0};
 const allowed=allowedStatuses(order);
 const configuredStages=order.stages||[];
 const dispatches=(order.dispatches||[]).filter(dispatch=>Number(dispatch.quantity)>0);
 const dispatched=dispatches.reduce((total,dispatch)=>total+Math.max(0,Number(dispatch.quantity)||0),0);
 const readyForDelivery=Math.max(0,(Number(quality.approved)||0)-dispatched);
 const balancePendingDispatch=Math.max(0,(Number(order.qty)||0)-dispatched);
 const saveReceivedQuantities=()=>{
  onUpdateMaterials(order.id,order.materials.map((material,index)=>({...material,receivedQuantity:Number(receivedDraft[index]??material.receivedQuantity)||0,expectedReceiptDate:expectedDateDraft[index]??material.expectedReceiptDate})));
  setReceivedDraft({});
  setExpectedDateDraft({});
 };
 const addMaterialRequirement=()=>{
  const quantity=Number(materialDraft.quantity)||0;
  if(quantity<=0){setMaterialFormError('Enter an expected quantity greater than zero.');return;}
  const receivedQuantity=Number(materialDraft.receivedQuantity)||0;
  onUpdateMaterials(order.id,[...(order.materials||[]),{...materialDraft,quantity,expectedQuantity:quantity,receivedQuantity,pendingQuantity:Math.max(0,quantity-receivedQuantity),availability:materialAvailability({...materialDraft,quantity,receivedQuantity})}]);
  setMaterialFormOpen(false);
  setMaterialFormError('');
  setMaterialDraft(current=>({...current,description:'',quantity:'',receivedQuantity:'0',expectedReceiptDate:''}));
 };
 return <div className="job-detail-page">
  <button className="text-button back-to-orders" onClick={onBack}><ChevronLeft size={17}/> Back to job orders</button>
  <div className="job-detail-heading"><div><div className="job-title-line"><h2>{order.id}</h2><OrderStatusBadge order={order}/></div><p>{order.customer} {order.customerReference&&<span>· Customer ref {order.customerReference}</span>}</p></div><div className="job-detail-actions">{order.recordType==='Confirmed'?<Field label="Production status"><select aria-label="Production status" value={order.status} disabled={!allowed.length} onChange={event=>onUpdateStatus(order.id,event.target.value)}><option>{order.status}</option>{allowed.map(status=><option key={status}>{status}</option>)}</select></Field>:<><Field label="Pre-confirmation status"><select aria-label="Pre-confirmation status" value={order.recordType} onChange={event=>onUpdateType(order.id,event.target.value)}>{preConfirmationStatuses.map(status=><option key={status}>{status}</option>)}</select></Field><Field label="Expected completion (required to confirm)"><input aria-label="Expected completion date" type="date" value={completionDateDraft} onChange={event=>setCompletionDateDraft(event.target.value)}/></Field><Field label="Batch ID (required to confirm)"><div className="batch-id-control"><input aria-label="Batch ID" value={batchIdDraft} onChange={event=>setBatchIdDraft(event.target.value)} placeholder="Enter batch ID"/><button className="btn secondary" onClick={()=>setBatchIdDraft(onGenerateBatchId(order.orderDate||order.date))}>Generate</button></div></Field><button className="btn primary" onClick={()=>onConfirm(order.id,batchIdDraft,completionDateDraft)}><CheckCircle2 size={16}/> Confirm order</button></>}</div></div>
  <div className="job-detail-tabs" role="tablist">{tabs.map(([label,Icon])=><button role="tab" aria-selected={tab===label} className={tab===label?'active':''} onClick={()=>setTab(label)} key={label}><Icon size={15}/>{label}</button>)}</div>
  {tab==='Overview'&&<div className="job-tab-content">
   <div className="job-overview-highlights"><div><small>Expected completion</small><b>{displayDate(order.dueDate)}</b></div><div><small>Production model</small><b>{order.productionModel}</b></div><div><small>Specifications</small><b>{order.specifications.length} towel line{order.specifications.length===1?'':'s'}</b></div></div>
   <Panel title="Quantity tracking"><div className="quantity-track-grid">
    <div><small>Total required</small><b>{fmt(order.qty)} pcs</b></div>
    <div><small>Materials received</small><b>{summarizeMaterialAmounts(order.materials,'received')}</b></div>
    <div><small>Production completed</small><b>{fmt(order.completed||0)} pcs</b></div>
    <div><small>Pending production</small><b>{fmt(Math.max(0,order.qty-(order.completed||0)))} pcs</b></div>
    <div><small>QC inspected</small><b>{fmt(quality.inspected||0)} pcs</b></div>
    <div><small>Quality-approved</small><b>{fmt(quality.approved||0)} pcs</b></div>
    <div><small>Rework</small><b>{fmt(quality.rework||0)} pcs</b></div>
    <div><small>Rejected</small><b>{fmt(quality.rejected||0)} pcs</b></div>
    <div><small>Ready for delivery</small><b>{fmt(readyForDelivery)} pcs</b></div>
   </div></Panel>
   <Panel title="Production progress"><div className="large-progress"><span><i style={{width:`${progress}%`}}/></span><b>{progress}%</b></div><small>{fmt(order.completed||0)} of {fmt(order.qty)} pieces produced</small></Panel>
   <div className="two-col"><Panel title="Customer & order"><Line label="Customer / exporter" value={order.customer}/><Line label="Contact person" value={order.contactPerson||'—'}/><Line label="Customer reference" value={order.customerReference||'—'}/><Line label="Job order date" value={displayDate(order.orderDate||order.date)}/><Line label="Lifecycle" value={order.recordType==='Confirmed'?'Confirmed production order':`${order.recordType} · pre-confirmation`}/></Panel>
    <Panel title="Order planning"><Line label="Planned completion" value={displayDate(order.plannedCompletionDate||order.dueDate)}/><Line label="Machine assignments" value={order.machines?.length?order.machines.join(', '):'Not assigned'}/><Line label="Batch identification" value={order.batchId||'Not assigned'}/><Line label="Planned workflow stages" value={order.stages.length}/></Panel></div>
  </div>}
  {tab==='Specifications'&&<div className="job-tab-content"><div className="detail-spec-grid">{order.specifications.map((line,index)=><section className="detail-spec-card" key={`${order.id}-spec-${index}`}><div className="detail-spec-title"><span>Line {index+1}</span><h3>{line.type}</h3><b>{fmt(line.quantity)} pcs</b></div><div className="spec-detail-grid"><Line label="Dimensions" value={line.dimensions||'—'}/><Line label="GSM" value={line.gsm||'—'}/><Line label="Colour" value={line.colour||'—'}/><Line label="Stitching" value={line.stitches?.length?line.stitches.map(stitchMeasurementLabel).join(', '):'Not specified'}/><Line label="Fabric / weave" value={line.fabric||'—'}/><Line label="Design" value={line.design||'—'}/><Line label="Borders / edge" value={line.borders||'—'}/><Line label="Branding" value={line.branding||'—'}/><Line label="Packaging" value={line.packaging||'—'}/></div></section>)}</div></div>}
  {tab==='Materials'&&<div className="job-tab-content">
   <div className="material-ownership-note"><span className="owner-dot factory-dot"/> Factory-Owned <span className="owner-dot customer-dot"/> Customer-Owned{order.recordType!=='Confirmed'&&<button className="btn secondary" onClick={()=>setMaterialFormOpen(open=>!open)}><Plus size={14}/> Add material requirement</button>}</div>
   {(order.materials||[]).length?<><div className="table-wrap"><table className="materials-detail-table"><thead><tr><th>Material input</th><th>Ownership / source</th><th>Expected</th><th>Received / available</th><th>Pending</th><th>Availability</th><th>ETA</th></tr></thead><tbody>{order.materials.map((line,index)=>{const amounts=materialQuantities(line);const received=Number(receivedDraft[index]??amounts.received)||0;const availability=materialAvailability({...line,receivedQuantity:received});return <tr key={`${order.id}-material-${index}`}><td><b>{line.type}</b><small className="order-reference">{line.description||'—'}</small></td><td><OwnerBadge owner={line.ownership}/><small className="order-reference">{line.source||'Source not recorded'}</small></td><td>{fmt(amounts.expected)} {line.unit}</td><td><input className="material-received-input" type="number" min="0" aria-label={`${line.source==='Direct receipt against Job Order'?'Received':'Available'} quantity for ${line.type}`} value={receivedDraft[index]??amounts.received} onChange={event=>setReceivedDraft(current=>({...current,[index]:event.target.value}))}/><small className="order-reference">{line.source==='Direct receipt against Job Order'?'Received against job order':'Entered inventory quantity'}</small></td><td>{fmt(Math.max(0,amounts.expected-received))} {line.unit}</td><td><span className={`availability-pill ${availability==='Available'?'available':'pending'}`}>{availability}</span></td><td>{order.recordType==='Confirmed'?displayDate(line.expectedReceiptDate):<input type="date" aria-label={`Expected receipt date for ${line.type}`} value={expectedDateDraft[index]??line.expectedReceiptDate??''} onChange={event=>setExpectedDateDraft(current=>({...current,[index]:event.target.value}))}/>}</td></tr>})}</tbody></table></div>
    <div className="material-update-actions"><span>Entered quantities are not verified against or reserved from actual inventory.</span>{(Object.keys(receivedDraft).length>0||Object.keys(expectedDateDraft).length>0)&&<button className="btn primary" onClick={saveReceivedQuantities}><Save size={15}/> Save material updates</button>}</div></>:<div className="order-empty compact-empty"><Package size={25}/><b>No material requirements recorded</b><span>Add applicable inputs before converting this pre-confirmation record.</span></div>}
   {materialFormOpen&&<section className="preconfirm-material-editor"><h3>Add material requirement</h3><div className="wizard-form-grid three">
    <Field label="Input type"><select value={materialDraft.type} onChange={event=>setMaterialDraft(current=>({...current,type:event.target.value,unit:defaultMaterialUnit(event.target.value)}))}>{materialTypes.map(type=><option key={type}>{type}</option>)}</select></Field>
    <Field label="Description"><input value={materialDraft.description} onChange={event=>setMaterialDraft(current=>({...current,description:event.target.value}))}/></Field>
    <Field label="Ownership"><select value={materialDraft.ownership} onChange={event=>setMaterialDraft(current=>({...current,ownership:event.target.value}))}><option>Customer-Owned</option><option>Factory-Owned</option></select></Field>
    <Field label="Material sourcing"><select value={materialDraft.source} onChange={event=>setMaterialDraft(current=>({...current,source:event.target.value}))}><option>Direct receipt against Job Order</option><option>Allocate from Existing Inventory</option></select></Field>
    <Field label="Expected quantity"><div className="quantity-unit"><input type="number" min="1" value={materialDraft.quantity} onChange={event=>setMaterialDraft(current=>({...current,quantity:event.target.value}))}/><select aria-label="New material unit" value={materialDraft.unit} onChange={event=>setMaterialDraft(current=>({...current,unit:event.target.value}))}>{['kg','rolls','pieces','sets'].map(unit=><option key={unit}>{unit}</option>)}</select></div></Field>
    <Field label={materialDraft.source==='Direct receipt against Job Order'?'Received quantity':'Available quantity in inventory'}><input type="number" min="0" value={materialDraft.receivedQuantity} onChange={event=>setMaterialDraft(current=>({...current,receivedQuantity:event.target.value}))}/></Field>
    {Number(materialDraft.quantity)>Number(materialDraft.receivedQuantity)&&<Field label="Expected receipt / allocation date"><input type="date" value={materialDraft.expectedReceiptDate} onChange={event=>setMaterialDraft(current=>({...current,expectedReceiptDate:event.target.value}))}/></Field>}
   </div>{materialFormError&&<span className="wizard-error" role="alert">{materialFormError}</span>}<div className="form-actions"><button className="btn secondary" onClick={()=>{setMaterialFormOpen(false);setMaterialFormError('')}}>Cancel</button><button className="btn primary" onClick={addMaterialRequirement}><Save size={15}/> Save requirement</button></div></section>}
  </div>}
  {tab==='Production Workflow'&&<div className="job-tab-content">
   {order.recordType==='Confirmed'&&<section className="workflow-stage-manager"><div className="wizard-intro"><h3>Manage production stages</h3><p>Configure this order's stage sequence here, outside job order creation. Supervisor handover uses the saved stages.</p></div><div className="stage-choice-grid">{orderStages.map(stage=><label className={`stage-choice ${configuredStages.includes(stage)?'checked':''}`} key={stage}><input type="checkbox" checked={configuredStages.includes(stage)} onChange={event=>{const nextStages=event.target.checked?[...configuredStages,stage]:configuredStages.filter(item=>item!==stage);if(!nextStages.length){setStageError('Keep at least one production stage in the workflow.');return;}setStageError('');onUpdateStages(order.id,nextStages);}}/><span>{stage}</span></label>)}</div>{stageError&&<span className="wizard-error" role="alert">{stageError}</span>}</section>}
   <div className="workflow-summary"><b>{order.recordType==='Confirmed'?order.status:'Pre-confirmation'}</b><span>{configuredStages.length} planned stages · {fmt(order.qty)} pieces</span></div><div className="workflow-list">{configuredStages.map((stage,index)=>{const completed=order.status==='Completed'||(order.completed>0&&index<Math.max(1,Math.floor(progress/20)));const current=!completed&&order.status==='In Production'&&index===Math.min(configuredStages.length-1,Math.floor(progress/20));return <div className={`workflow-stage ${completed?'done':''} ${current?'current':''}`} key={`${order.id}-stage-${stage}`}><span>{completed?<CheckCircle2 size={17}/>:index+1}</span><div><b>{stage}</b><small>{completed?'Illustrative stage complete':current?'In progress':'Planned'}</small></div></div>})}</div><p className="muted">Workflow progress is illustrative and does not update production records.</p></div>}
  {tab==='Quality'&&<div className="job-tab-content"><div className="quality-kpis"><OrderKpi label="Inspected" value={fmt(quality.inspected)} Icon={ClipboardCheck} tone="blue"/><OrderKpi label="Approved" value={fmt(quality.approved)} Icon={CheckCircle2} tone="green"/><OrderKpi label="Rework" value={fmt(quality.rework)} Icon={Wrench} tone="amber"/><OrderKpi label="Rejected" value={fmt(quality.rejected)} Icon={AlertTriangle} tone="red"/><OrderKpi label="Ready for delivery" value={`${fmt(readyForDelivery)} pcs`} Icon={Truck} tone="blue"/></div><div className="notice">Job-order quality figures are illustrative and remain separate from the prototype production-entry review.</div></div>}
  {tab==='Dispatch'&&<div className="job-tab-content">
   <div className="dispatch-summary">
    <div><small>Ready for dispatch</small><b>{fmt(readyForDelivery)} pcs</b><span>QC-approved, not yet shipped</span></div>
    <div><small>Previously dispatched</small><b>{fmt(dispatched)} pcs</b><span>Recorded against this order</span></div>
    <div><small>Balance pending dispatch</small><b>{fmt(balancePendingDispatch)} pcs</b><span>Of total required quantity</span></div>
   </div>
   {dispatches.length?<div className="table-wrap"><table><thead><tr><th>Dispatch date</th><th>Challan / note</th><th>Quantity</th><th>Status</th></tr></thead><tbody>{dispatches.map((dispatch,index)=><tr key={`${order.id}-dispatch-${index}`}><td>{dispatch.date==='—'?'—':displayDate(dispatch.date)}</td><td>{dispatch.challan}</td><td>{fmt(dispatch.quantity)} pcs</td><td><Status>{dispatch.status}</Status></td></tr>)}</tbody></table></div>:<div className="order-empty compact-empty"><Truck size={25}/><b>No dispatches recorded</b><span>No dispatch has been recorded for this illustrative job order.</span></div>}
  </div>}
  {tab==='Activity History'&&<div className="job-tab-content"><div className="activity-list">{(order.activity||[]).map((activity,index)=><div className="activity-entry" key={`${order.id}-activity-${index}`}><span><History size={15}/></span><div><b>{activity.message}</b><small>{activity.date}</small></div></div>)}</div></div>}
 </div>;
}
function Materials({receipts,search,setSearch,onAdd}){
 const filtered=receipts.filter(r=>`${r.id} ${r.supplier} ${r.job} ${r.material} ${r.bill}`.toLowerCase().includes(search.toLowerCase()));
 return <><PageHeading title="Material Receiving" sub="Record incoming materials and link each receipt to a job order." action={<button className="btn primary" onClick={onAdd}><Plus size={16}/> Record Receipt</button>}/>
  <div className="stats four"><Stat label="Receipts recorded" value={receipts.length}/><Stat label="Quantity received" value={fmt(receipts.reduce((s,r)=>s+r.qty,0))}/><Stat label="Linked job orders" value={new Set(receipts.map(r=>r.job)).size}/><Stat label="Receipt records" value="Sample"/></div>
  <div className="toolbar"><div className="search"><Search size={16}/><input placeholder="Search receipt, supplier or job order..." value={search} onChange={e=>setSearch(e.target.value)}/></div></div>
  <DataTable headers={['Receipt ID','Date','Supplier / Customer','Job Order','Material','Bill / Challan','Quantity','Source']} rows={filtered.map(r=>[<b>{r.id}</b>,r.date,r.supplier,r.job,r.material,r.bill,fmt(r.qty),<Status>{r.source}</Status>])}/>
 </>
}
function ProductionEntry({employees,orders,machines,entries,onSave,go,notify}){
 const availableOrders=orders.filter(order=>order.recordType==='Confirmed'&&['Ready for Production','In Production','Partially Completed'].includes(order.status));
 const [form,setForm]=useState({employeeId:'E002',jobId:'JO-2026-001',specIndex:'0',date:demoToday,reportType:'hourly',interval:'09:00–10:00',quantity:'',stitch:'1/2',stage:'Stitching',remarks:''});
 const [resubmissionId,setResubmissionId]=useState('');
 const [error,setError]=useState('');
 const employee=employees.find(item=>item.id===form.employeeId)||employees[0];
 const assignedMachine=employee&&machines.find(item=>`M-${String(item.no).padStart(2,'0')}`===employee.machine);
 const selectedOrder=availableOrders.find(order=>order.id===form.jobId);
 const specifications=selectedOrder?.specifications||[];
 const specification=specifications[Number(form.specIndex)]||specifications[0];
 const stitchOptionsForSpec=specification?.stitches?.length?specification.stitches:stitchOptions;
 const employeeEntries=entries.filter(entry=>entry.employeeId===form.employeeId);
 const setField=(field,value)=>setForm(current=>({...current,[field]:value}));
 const startResubmission=entry=>{
  const order=availableOrders.find(item=>item.id===entry.jobId);
  const specIndex=order?.specifications?.findIndex(line=>line.type===entry.towelType)??-1;
  setForm({employeeId:entry.employeeId,jobId:entry.jobId,specIndex:String(Math.max(0,specIndex)),date:entry.date,reportType:entry.reportType,interval:entry.interval,quantity:String(entry.quantity),stitch:entry.stitch,stage:entry.stage||'Stitching',remarks:entry.remarks||''});
  setResubmissionId(entry.id);
  setError('');
  window.scrollTo({top:0,behavior:'smooth'});
 };
 const submit=e=>{
  e.preventDefault();
  const duplicate=findDuplicateProductionEntry(entries,form,resubmissionId);
  if(duplicate){setError(`This employee, job order and reporting interval already has a submission (${duplicate.id}).`);return;}
  if(!employee||!selectedOrder||!specification)return;
  const current=resubmissionId?entries.find(entry=>entry.id===resubmissionId):null;
  const year=form.date.slice(0,4);
  const sequence=entries.filter(entry=>entry.id.startsWith(`PE-${year}-`)).reduce((max,entry)=>Math.max(max,Number(entry.id.split('-').pop())||0),0)+1;
  const submittedAt=new Date();
  const at=submittedAt.toLocaleString('en-IN');
  const entry={
   id:current?.id||`PE-${year}-${String(sequence).padStart(3,'0')}`,
   employeeId:employee.id,employeeName:employee.name,machine:employee.machine,jobId:selectedOrder.id,
   towelType:specification.type,dimensions:specification.dimensions||'Not specified',stitch:form.stitch,stage:form.stage,
   date:form.date,reportType:form.reportType,interval:form.interval,quantity:Number(form.quantity),
   remarks:form.remarks.trim(),status:'Pending',submittedBy:`${employee.name} (${employee.id})`,submittedAt:submittedAt.toISOString(),reviewedBy:'',reviewedAt:'',returnReason:'',
   history:[...(current?.history||[]),{action:current?'Resubmitted':'Submitted',actor:`${employee.name} (${employee.id})`,at}],
  };
  onSave(entry);
  setResubmissionId('');
  setError('');
  setForm(currentForm=>({...currentForm,quantity:'',remarks:''}));
  notify(`${entry.id} submitted as Pending in this prototype.`);
 };
 const dateLabel=date=>date||'—';
 return <><PageHeading title="Production Entry" sub="Record employee output against an active job order and reporting interval." action={<button className="btn secondary" onClick={()=>go('quality')}><BadgeCheck size={16}/> Open QC &amp; Approval</button>}/>
  <div className="notice">Prototype only: entries are stored in browser memory and reset on refresh. Sample employee and job order data are illustrative; no backend or payroll functions are connected.</div>
  <Panel title={resubmissionId?`Resubmit returned entry · ${resubmissionId}`:'New employee production entry'}>
   <form className="form-grid production-form" onSubmit={submit}>
    <Field label="Employee ID"><select required disabled={Boolean(resubmissionId)} value={form.employeeId} onChange={event=>{setField('employeeId',event.target.value);setError('')}}>{employees.map(item=><option key={item.id} value={item.id}>{item.id}</option>)}</select></Field>
    <Field label="Employee name"><input readOnly value={employee?.name||''}/></Field>
    <Field label="Assigned machine"><input readOnly value={employee?`${employee.machine}${assignedMachine?` · ${assignedMachine.model}`:''}`:''}/></Field>
    <Field label="Job order"><select required value={form.jobId} onChange={event=>{const nextOrder=availableOrders.find(order=>order.id===event.target.value);setForm(current=>({...current,jobId:event.target.value,specIndex:'0',stitch:'1/2',stage:nextOrder?.stages.includes(current.stage)?current.stage:nextOrder?.stages[0]||''}))}}><option value="">Select active job order</option>{availableOrders.map(order=><option key={order.id} value={order.id}>{order.id} · {order.customer}</option>)}</select></Field>
    <Field label="Towel type"><select required value={specification?form.specIndex:''} onChange={event=>{const next=specifications[Number(event.target.value)];setForm(current=>({...current,specIndex:event.target.value,stitch:next?.stitches?.[0]||'1/2'}))}}>{specifications.map((line,index)=><option key={`${selectedOrder?.id}-${index}`} value={index}>{line.type}</option>)}</select></Field>
    <Field label="Dimensions"><input readOnly value={specification?.dimensions||''}/></Field>
    <Field label="Stitch specification"><select required value={form.stitch} onChange={event=>setField('stitch',event.target.value)}>{stitchOptionsForSpec.map(stitch=><option key={stitch} value={stitch}>{stitchMeasurementLabel(stitch)}</option>)}</select></Field>
    <Field label="Production stage"><select required value={form.stage} onChange={event=>setField('stage',event.target.value)}>{(selectedOrder?.stages||[]).map(stage=><option key={stage}>{stage}</option>)}</select></Field>
    <Field label="Reporting interval type"><select value={form.reportType} onChange={event=>setForm(current=>({...current,reportType:event.target.value,interval:event.target.value==='hourly'?'09:00–10:00':'General'}))}><option value="hourly">Hourly</option><option value="shift">Shift</option></select></Field>
    <Field label="Production date"><input type="date" required value={form.date} onChange={event=>setField('date',event.target.value)}/></Field>
    <Field label={form.reportType==='hourly'?'Hour':'Shift'}><select required value={form.interval} onChange={event=>setField('interval',event.target.value)}>{(form.reportType==='hourly'?['06:00–07:00','07:00–08:00','08:00–09:00','09:00–10:00','10:00–11:00','11:00–12:00','12:00–13:00','13:00–14:00','14:00–15:00','15:00–16:00','16:00–17:00','17:00–18:00']:['Morning','Evening','General','Night']).map(interval=><option key={interval} value={interval}>{interval}</option>)}</select></Field>
    <Field label="Quantity produced (pieces)"><input type="number" min="1" step="1" required value={form.quantity} onChange={event=>setField('quantity',event.target.value)}/></Field>
    <Field label="Remarks (optional)"><input value={form.remarks} onChange={event=>setField('remarks',event.target.value)}/></Field>
    <div className="production-form-status"><span>Submission status</span><strong className="entry-status pending">Pending</strong><small>Supervisor review is required before this quantity is approved.</small></div>
    {error&&<div className="production-error" role="alert">{error}</div>}
    <div className="form-actions"><button type="button" className="btn secondary" onClick={()=>{setResubmissionId('');setError('');setForm(current=>({...current,quantity:'',remarks:''}))}}>Clear</button><button className="btn primary" disabled={!availableOrders.length}><Save size={16}/>{resubmissionId?'Resubmit for approval':'Submit production'}</button></div>
   </form>
  </Panel>
  <div className="production-section-heading"><div><h3>Recent submissions · {employee?.name||'Employee'}</h3><span>Resubmitted records keep their prior review events for audit.</span></div></div>
  {employeeEntries.length?<div className="table-wrap production-table-wrap"><table className="production-table"><thead><tr><th>Entry / date</th><th>Job order &amp; towel</th><th>Machine / stitch</th><th>Reporting interval</th><th>Quantity</th><th>Status / audit</th><th>Action</th></tr></thead><tbody>{employeeEntries.map(entry=><tr key={entry.id}><td><b>{entry.id}</b><small>{dateLabel(entry.date)}</small></td><td><b>{entry.jobId}</b><small>{entry.towelType} · {entry.dimensions}</small></td><td>{entry.machine}<small>{entry.stage||'Stage not specified'} · Stitch {entry.stitch}</small></td><td>{reportIntervalLabel(entry.reportType)}<small>{entry.interval}</small></td><td>{fmt(entry.quantity)} pcs</td><td><span className={`entry-status ${entry.status.toLowerCase()}`}>{entry.status}</span>{entry.status==='Returned'&&<small className="entry-return-reason">{entry.history.filter(event=>event.action==='Returned').map(event=>event.reason).join(' · ')}</small>}</td><td>{entry.status==='Returned'?<button className="btn secondary production-action" onClick={()=>startResubmission(entry)}>Edit &amp; resubmit</button>:<small>—</small>}</td></tr>)}</tbody></table></div>:<div className="order-empty compact-empty"><FileText size={23}/><b>No submissions yet</b><span>New entries for this employee will appear here.</span></div>}
 </>
}
function ProductionReview({entries,onReview,title='QC & Approval',subtitle='Review employee production submissions and retain every decision for audit.'}){
 const [search,setSearch]=useState('');
 const [employeeFilter,setEmployeeFilter]=useState('All');
 const [jobFilter,setJobFilter]=useState('All');
 const [statusFilter,setStatusFilter]=useState('All');
 const [returningId,setReturningId]=useState('');
 const [returnReason,setReturnReason]=useState('');
 const [returnError,setReturnError]=useState('');
 const totals=entries.reduce((result,entry)=>{
  const key=entry.status.toLowerCase();
  result[key]=(result[key]||0)+Number(entry.quantity||0);
  return result;
 },{pending:0,approved:0,returned:0});
 const employees=[...new Map(entries.map(entry=>[entry.employeeId,{id:entry.employeeId,name:entry.employeeName}])).values()];
 const jobs=[...new Set(entries.map(entry=>entry.jobId))];
 const normalizedSearch=search.trim().toLowerCase();
 const filtered=entries.filter(entry=>(employeeFilter==='All'||entry.employeeId===employeeFilter)&&(jobFilter==='All'||entry.jobId===jobFilter)&&(statusFilter==='All'||entry.status===statusFilter)&&(!normalizedSearch||`${entry.id} ${entry.employeeId} ${entry.employeeName} ${entry.jobId} ${entry.towelType} ${entry.dimensions}`.toLowerCase().includes(normalizedSearch)));
 const returnEntry=entry=>{
  if(!returnReason.trim()){setReturnError('A return reason is required.');return;}
  onReview(entry.id,'Returned',returnReason.trim());
  setReturningId('');
  setReturnReason('');
  setReturnError('');
 };
 return <><PageHeading title={title} sub={subtitle}/>
  <div className="notice">Prototype only: the sample records are illustrative and saved in browser memory. Only entries marked Approved are included in approved production totals; no payroll or payment calculations are performed.</div>
  <div className="stats four production-review-stats"><Stat label="Pending quantity" value={`${fmt(totals.pending)} pcs`}/><Stat label="Approved production quantity" value={`${fmt(totals.approved)} pcs`}/><Stat label="Returned quantity" value={`${fmt(totals.returned)} pcs`}/><Stat label="Entries in review history" value={entries.length}/></div>
  <div className="production-filters">
   <div className="search"><Search size={16}/><input aria-label="Search production entries" placeholder="Search employee, entry or job order..." value={search} onChange={event=>setSearch(event.target.value)}/></div>
   <select aria-label="Filter by employee" value={employeeFilter} onChange={event=>setEmployeeFilter(event.target.value)}><option value="All">All employees</option>{employees.map(item=><option key={item.id} value={item.id}>{item.name} ({item.id})</option>)}</select>
   <select aria-label="Filter by job order" value={jobFilter} onChange={event=>setJobFilter(event.target.value)}><option value="All">All job orders</option>{jobs.map(job=><option key={job} value={job}>{job}</option>)}</select>
   <select aria-label="Filter by status" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}><option value="All">All statuses</option>{['Pending','Approved','Returned'].map(status=><option key={status}>{status}</option>)}</select>
  </div>
  <div className="production-section-heading"><div><h3>Employee production entries</h3><span>{filtered.length} of {entries.length} records · submitted quantity is shown as entered</span></div></div>
  {filtered.length?<div className="table-wrap production-table-wrap"><table className="production-table review-table"><thead><tr><th>Entry / employee</th><th>Job order / production details</th><th>Machine / interval</th><th>Quantity</th><th>Status / decision history</th><th>Supervisor action</th></tr></thead><tbody>{filtered.map(entry=>{const submitted=latestSubmissionEvent(entry);return <tr key={entry.id}><td><b>{entry.id}</b><small>{entry.employeeName} ({entry.employeeId}) · {entry.date}</small><small>Entered by: {submitted?.actor||entry.employeeName}</small><small>Submitted: {submitted?.at||'Not recorded'}</small></td><td><b>{entry.jobId}</b><small>{entry.towelType} · {entry.dimensions} · Stitch {entry.stitch}</small><small>Stage: {entry.stage||'Not specified'}</small>{entry.remarks&&<small className="entry-remarks">Remarks: {entry.remarks}</small>}</td><td>{entry.machine}<small>{reportIntervalLabel(entry.reportType)} · {entry.interval}</small></td><td><b>{fmt(entry.quantity)} pcs</b></td><td><span className={`entry-status ${entry.status.toLowerCase()}`}>{entry.status}</span><details className="entry-audit"><summary>History ({entry.history.length})</summary><div>{entry.history.map((event,index)=><p key={`${entry.id}-history-${index}`}><b>{event.action}</b> · {event.actor}<small>{event.at}</small>{event.reason&&<small className="entry-return-reason">Reason: {event.reason}</small>}</p>)}</div></details></td><td>{entry.status==='Pending'?returningId===entry.id?<div className="return-editor"><label htmlFor={`return-reason-${entry.id}`}>Return reason (required)</label><textarea id={`return-reason-${entry.id}`} rows="3" value={returnReason} onChange={event=>{setReturnReason(event.target.value);setReturnError('')}}/><div className="return-actions"><button className="btn secondary production-action" onClick={()=>{setReturningId('');setReturnReason('');setReturnError('')}}>Cancel</button><button className="btn primary production-action" onClick={()=>returnEntry(entry)}>Confirm return</button></div>{returnError&&<small className="production-error" role="alert">{returnError}</small>}</div>:<div className="review-actions"><button className="btn primary production-action" onClick={()=>onReview(entry.id,'Approved')}><CheckCircle2 size={14}/> Approve</button><button className="btn secondary production-action" onClick={()=>{setReturningId(entry.id);setReturnReason('');setReturnError('')}}>Return</button></div>:<small className="review-complete">Review recorded · audit preserved</small>}</td></tr>})}</tbody></table></div>:<div className="order-empty compact-empty"><Search size={23}/><b>No matching production entries</b><span>Try changing the employee, job order, status or search filters.</span></div>}
 </>
}
function EmployeeHome({employee,orders,machines,entries,rateConfig,focusTimerSeconds,focusTimerRunning,onToggleFocusTimer,onResetFocusTimer,go}){
 const currentEmployee=employee||productionEmployees[0];
 const order=orders.find(item=>item.id===currentEmployee.jobId);
 const product=order?.specifications?.[0];
 const machine=machines.find(item=>`M-${String(item.no).padStart(2,'0')}`===currentEmployee.machine);
 const todayEntries=entries.filter(entry=>entry.date===demoToday);
 const submittedToday=todayEntries.reduce((total,entry)=>total+Number(entry.quantity||0),0);
 const approvedEntriesToday=todayEntries.filter(entry=>entry.status==='Approved');
 const approvedToday=approvedEntriesToday.reduce((total,entry)=>total+Number(entry.quantity||0),0);
 const pendingToday=todayEntries.filter(entry=>entry.status==='Pending').reduce((total,entry)=>total+Number(entry.quantity||0),0);
 const returnedToday=todayEntries.filter(entry=>entry.status==='Returned').reduce((total,entry)=>total+Number(entry.quantity||0),0);
 const target=Number(currentEmployee.target)||0;
 const rateResult=calculateProductivityRate(approvedToday,target,rateConfig);
 const achievement=rateResult.achievement;
 const remaining=Math.max(0,target-approvedToday);
 const nextMilestone=productivityMilestones.find(milestone=>achievement<milestone);
 const activeTiers=rateResult.breakdown.filter(tier=>tier.quantity>0);
 const currentTier=activeTiers[activeTiers.length-1]||rateConfig.tiers[0];
 const nextRateTier=rateConfig.tiers.slice(1).find(tier=>tier.from>=achievement);
 const progressMessage=achievement>=150
  ?"Excellent productivity today! You've reached the highest illustrative rate level."
  :achievement>=100
   ?"Daily target achieved! Approved production continues to build through higher rate tiers."
   :achievement>=75
    ?"You're making good progress! Keep focusing on approved quality production."
    :achievement>=50
     ?"You're getting closer to the next rate level as approved pieces add up."
     :"Every approved piece counts. You're building steady progress toward your target.";
 const recentEntries=[...entries].sort((a,b)=>latestSubmissionTime(b)-latestSubmissionTime(a)).slice(0,3);
 return <div className="portal-screen employee-portal">
  <PageHeading title="Tailor Home" sub="Your personal stitching companion for today's shift." tag="Illustrative tailor preview"/>
  <div className="tailor-prototype-note">Prototype view for {currentEmployee.name} · Tailor ID {currentEmployee.id}. This role preview is not authentication; records are illustrative and saved in browser memory.</div>
  <section className="tailor-welcome">
   <div className="tailor-welcome-top"><div><p>Welcome back</p><h2>{currentEmployee.name}</h2><span>Tailor ID · {currentEmployee.id} <i/> {formatPrototypeDate(demoToday)}</span></div><span className={`tailor-status ${currentEmployee.workingStatus==='Working'?'working':'break'}`}><i/>{currentEmployee.workingStatus}</span></div>
   <div className="tailor-assignment-strip"><span><small>Current job</small><b>{order?.id||'Not assigned'} · {product?.type||'—'}</b></span><span><small>Machine</small><b>{currentEmployee.machine}{machine?` · ${machine.model}`:''}</b></span><span><small>Stage</small><b>{currentEmployee.stage}</b></span></div>
  </section>
  <section className="tailor-hero-progress">
   <div className="tailor-hero-top"><div><span className="tailor-eyebrow">Today's approved production</span><h2>{fmt(approvedToday)} <small>of {fmt(target)} pcs</small></h2></div><strong>{Math.round(achievement)}<small>% achieved</small></strong></div>
   <div className="tailor-progress-track" role="progressbar" aria-label="Approved production target achievement" aria-valuemin="0" aria-valuemax="150" aria-valuenow={Math.min(150,Math.round(achievement))} aria-valuetext={`${Math.round(achievement)}% of target`}>
    <span style={{width:`${Math.min(150,achievement)/150*100}%`}}/><i><b>100% target</b></i>
   </div>
   <div className="tailor-progress-scale"><span>0%</span><span>150%</span></div>
   <div className="tailor-hero-footer"><div><b>{progressMessage}</b><small>{remaining?`${fmt(remaining)} approved pieces to reach today's target.`:'Daily target reached. Keep building quality output.'}</small></div><span className="tailor-next-milestone">{nextMilestone?`Next milestone · ${nextMilestone}%`:'All milestones reached'}</span></div>
  </section>
  <section className="tailor-kpi-grid" aria-label="Today's tailor performance">
   <article className="tailor-kpi-card teal"><small>Approved pieces</small><strong>{fmt(approvedToday)}</strong><span>Supervisor approved</span></article>
   <article className="tailor-kpi-card orange"><small>Estimated production value</small><strong>{formatCurrency(rateResult.total)}</strong><span>Approved pieces only</span></article>
   <article className="tailor-kpi-card blue"><small>Focus timer</small><strong className="tailor-timer-value">{formatFocusTime(focusTimerSeconds)}</strong><div className="tailor-timer-actions"><button type="button" onClick={onToggleFocusTimer}>{focusTimerRunning?'Pause':'Start'}</button><button type="button" onClick={onResetFocusTimer} disabled={focusTimerSeconds===0&&!focusTimerRunning}>Reset</button></div></article>
   <article className="tailor-kpi-card pink"><small>Next achievement</small><strong>{nextMilestone?`${nextMilestone}%`:'Complete'}</strong><span>{nextMilestone?`${fmt(Math.max(0,Math.ceil(target*nextMilestone/100-approvedToday)))} approved pcs to go`:'Every personal milestone reached'}</span></article>
   <article className="tailor-kpi-card yellow"><small>Pending approval</small><strong>{fmt(pendingToday)} <i>pcs</i></strong><span>Waiting for supervisor review</span></article>
   <article className="tailor-kpi-card coral"><small>Returned for review</small><strong>{fmt(returnedToday)} <i>pcs</i></strong><span>Reason stays in your history</span></article>
  </section>
  <ProductivityRateSummary result={rateResult} rateConfig={rateConfig} target={target} currentTier={currentTier} nextRateTier={nextRateTier}/>
  <section className="tailor-achievements">
   <div className="tailor-section-heading"><div><span className="tailor-eyebrow">Your progress, your pace</span><h2>Achievements</h2></div><span>{Math.round(achievement)}% of daily target</span></div>
   <div className="tailor-milestone-grid">{productivityMilestones.map(milestone=>{
   const reached=achievement>=milestone;
   const next=milestone===nextMilestone;
   return <article key={milestone} className={`tailor-milestone ${reached?'reached':''} ${next?'next':''}`}><span>{reached?<CheckCircle2 size={18}/>:<CircleDot size={18}/>}</span><b>{milestone}%</b><small>{reached?'Milestone reached':next?'Up next':'On your path'}</small></article>;
  })}<article className={`tailor-milestone quality ${approvedEntriesToday.length?'reached':''}`}><span><CheckCircle2 size={18}/></span><b>Quality</b><small>{approvedEntriesToday.length?`${approvedEntriesToday.length} approved ${approvedEntriesToday.length===1?'entry':'entries'}`:'Recognition follows supervisor approval'}</small></article></div>
  </section>
  <section className="tailor-recent">
   <div className="tailor-section-heading"><div><span className="tailor-eyebrow">Your records</span><h2>Recent stitching</h2></div><button className="tailor-text-button" onClick={()=>go('my-production')}>See all history</button></div>
   {recentEntries.length?<div className="tailor-recent-list">{recentEntries.map(entry=><article className="tailor-recent-item" key={entry.id}><div><b>{entry.jobId} · {entry.towelType}</b><small>{entry.date} · {reportIntervalLabel(entry.reportType)} {entry.interval}</small></div><strong>{fmt(entry.quantity)} pcs</strong><span className={`tailor-entry-status ${entry.status.toLowerCase()}`}>{entry.status}</span></article>)}</div>:<p className="tailor-empty">No production entries submitted yet.</p>}
   <div className="tailor-home-actions"><button className="tailor-primary-button" onClick={()=>go('employee-production')}><PencilLine size={16}/> Start stitching entry</button><span>Daily submitted · {fmt(submittedToday)} pcs</span></div>
  </section>
 </div>
}
function ProductivityRateSummary({result,rateConfig,target,currentTier,nextRateTier}){
 const activeTiers=result.breakdown.filter(tier=>tier.quantity>0);
 return <section className="tailor-rate-card">
  <div className="tailor-section-heading"><div><span className="tailor-eyebrow">Approved-only calculation</span><h2>Productivity piece-rate</h2></div><span className="tailor-rate-category">{rateConfig.category}</span></div>
  <div className="tailor-rate-highlights"><article><small>Basic rate</small><b>{formatCurrency(rateConfig.basicRate)}<i> / pc</i></b></article><article><small>Current achieved slab</small><b>{currentTier.to===null?`Above ${currentTier.from}%`:`${currentTier.from}–${currentTier.to}%`}<i> · {formatCurrency(currentTier.rate)}/pc</i></b></article><article><small>Next rate milestone</small><b>{nextRateTier?`${nextRateTier.from}% · ${formatCurrency(nextRateTier.rate)}/pc`:'Maximum tier reached'}</b></article><article className="tailor-rate-value"><small>Estimated production value</small><b>{formatCurrency(result.total)}</b><i>{fmt(result.approved)} approved pcs</i></article></div>
  <details className="tailor-rate-details"><summary>View incremental rate breakdown</summary>
   {activeTiers.length?<div className="tailor-rate-table-wrap"><table><thead><tr><th>Achievement slab</th><th>Approved pcs</th><th>Rate / pc</th><th>Slab value</th></tr></thead><tbody>{activeTiers.map(tier=><tr key={`${tier.from}-${tier.to}`}><td>{tier.to===null?`Above ${tier.from}%`:`${tier.from}–${tier.to}%`}</td><td>{fmt(tier.quantity)}</td><td>{formatCurrency(tier.rate)}</td><td>{formatCurrency(tier.amount)}</td></tr>)}</tbody></table></div>:<p>Approved production will appear after supervisor review.</p>}
   <p>Illustrative example: 300 approved pcs at {formatCurrency(rateConfig.tiers[0].rate)} plus 60 pcs above target at {formatCurrency(rateConfig.tiers[1].rate)} = {formatCurrency(300*rateConfig.tiers[0].rate+60*rateConfig.tiers[1].rate)}. Higher rates apply only above each threshold. Intermediate rates are configurable examples, not confirmed policy.</p>
  </details>
  <small className="tailor-rate-disclaimer">Prototype estimate only. No payroll or payment calculations are performed.</small>
 </section>;
}
function assignedTailorJobSpecs(employee,orders){
 const configured=Array.isArray(employee.jobAssignments);
 const assignments=configured?employee.jobAssignments:[...new Set([...(Array.isArray(employee.jobIds)?employee.jobIds:[]),employee.jobId].filter(Boolean))].map(jobId=>({jobId,machine:employee.machine,stage:employee.stage}));
 return assignments.flatMap(assignment=>{
  const order=orders.find(item=>item.id===assignment.jobId&&item.customer===towelCustomer&&item.recordType==='Confirmed'&&!['Cancelled','Completed'].includes(item.status));
  if(!order)return [];
  const specifications=order.specifications||[];
  const assignedIndex=assignment.specificationIndex??assignment.productIndex;
  const typeIndex=assignment.towelType?specifications.findIndex(line=>line.type===assignment.towelType):-1;
  const indices=assignedIndex!==undefined&&assignedIndex!==null?[Number(assignedIndex)]:typeIndex>=0?[typeIndex]:specifications.map((_,index)=>index);
  return indices.filter(index=>Number.isInteger(index)&&index>=0&&index<specifications.length).map(index=>({
   key:`${order.id}:${index}`,
   jobId:order.id,
   order,
   product:specifications[index],
   productIndex:index,
   machine:assignment.machine||employee.machine,
   stage:assignment.stage||employee.stage||'Stitching',
  }));
 });
}
function EmployeePortalProductionEntry({employee,orders,machines,entries,resubmissionId,getNextEntryId,onSave,onCancelResubmission,go,notify}){
 const currentEmployee=employee||productionEmployees[0];
 const availableAssignments=assignedTailorJobSpecs(currentEmployee,orders);
 const resubmission=entries.find(entry=>entry.id===resubmissionId);
 const initialForm=()=>{
  const priorAssignment=resubmission&&availableAssignments.find(item=>item.jobId===resubmission.jobId&&item.product.type===resubmission.towelType);
  const defaultAssignment=priorAssignment||availableAssignments[0];
  if(resubmission){
   const reportType=resubmission.reportType==='shift'?'hourly':resubmission.reportType;
   return {jobId:priorAssignment?.jobId||resubmission.jobId,productIndex:String(priorAssignment?.productIndex??0),date:resubmission.date,reportType,interval:resubmission.reportType==='shift'?'09:00–10:00':resubmission.interval,quantity:String(resubmission.quantity),remarks:resubmission.remarks||''};
  }
  return {jobId:defaultAssignment?.jobId||'',productIndex:String(defaultAssignment?.productIndex??0),date:demoToday,reportType:'half-hourly',interval:'09:00–09:30',quantity:'',remarks:''};
 };
 const [form,setForm]=useState(initialForm);
 const [error,setError]=useState('');
 const selectedAssignment=availableAssignments.find(item=>item.jobId===form.jobId&&item.productIndex===Number(form.productIndex));
 const order=selectedAssignment?.order;
 const product=selectedAssignment?.product;
 const assignedMachineId=selectedAssignment?.machine||'';
 const assignedMachine=machines.find(item=>`M-${String(item.no).padStart(2,'0')}`===assignedMachineId);
 const validMachineAssignment=Boolean(order&&assignedMachine&&order.machines?.includes(assignedMachineId));
 const productionStage=selectedAssignment?.stage||'';
 const validStitchingStage=Boolean(order&&productionStage==='Stitching'&&order.stages?.includes('Stitching'));
 const assignmentIssue=!availableAssignments.length
  ?'No assigned ABC Textiles job orders are available. Ask your supervisor to assign an order.'
  :!selectedAssignment?'Select one of your assigned job orders.'
  :!validMachineAssignment?'This job order has no valid machine assignment. Ask your supervisor to assign an active machine before submitting.'
  :!validStitchingStage?'This job is not assigned to the Stitching stage. Ask your supervisor to update the production assignment.'
  :'';
 const intervals=productionTimeIntervals(form.reportType);
 const submit=event=>{
  event.preventDefault();
  if(!selectedAssignment||!product||!validMachineAssignment||!validStitchingStage){setError(assignmentIssue||'Select a valid assigned job order before submitting.');return;}
  const candidate={...form,employeeId:currentEmployee.id};
  const duplicate=findDuplicateProductionEntry(entries,candidate,resubmissionId);
  if(duplicate){setError(`You already have an entry for this job and time interval (${duplicate.id}).`);return;}
  const previous=resubmission?entries.find(entry=>entry.id===resubmission.id):null;
  const submittedAt=new Date();
  const at=submittedAt.toLocaleString('en-IN');
  const entry={
   id:previous?.id||getNextEntryId(form.date),
   employeeId:currentEmployee.id,employeeName:currentEmployee.name,machine:assignedMachineId,
   jobId:order.id,towelType:product.type,dimensions:product.dimensions||'',stitch:specificationStitch(product),stage:productionStage,
   date:form.date,reportType:form.reportType,interval:form.interval,quantity:Number(form.quantity),
   remarks:form.remarks.trim(),status:'Pending',submittedBy:`${currentEmployee.name} (${currentEmployee.id})`,submittedAt:submittedAt.toISOString(),reviewedBy:'',reviewedAt:'',returnReason:'',
   history:[...(previous?.history||[]),{action:previous?'Resubmitted':'Submitted',actor:`${currentEmployee.name} (${currentEmployee.id})`,at}],
  };
  onSave(entry);
  setError('');
  setForm(current=>({...current,quantity:'',remarks:''}));
  notify(`${entry.id} submitted as Pending in this prototype.`);
 };
 const defaultAssignment=availableAssignments[0];
 const resetForm={jobId:defaultAssignment?.jobId||'',productIndex:String(defaultAssignment?.productIndex??0),date:demoToday,reportType:'half-hourly',interval:'09:00–09:30',quantity:'',remarks:''};
 return <div className="portal-screen employee-portal">
  <PageHeading title="Stitching Entry" sub="Record completed stitching production against your assigned job and machine." action={<button className="tailor-secondary-button" onClick={()=>go('my-production')}>My Production</button>}/>
  <div className="tailor-prototype-note">Tailor portal preview · {currentEmployee.name} · Tailor ID {currentEmployee.id}. Entries use shared illustrative production records and remain in browser memory.</div>
  <section className="tailor-entry-context"><div><small>Customer</small><b>{order?.customer||towelCustomer}</b></div><div><small>Assigned job / product</small><b>{order?.id||'No job assigned'} · {product?.type||'—'}</b></div><div><small>Assigned machine</small><b>{validMachineAssignment?`${assignedMachineId} · ${assignedMachine.model}`:assignedMachineId||'Not assigned'}</b></div></section>
  <section className="tailor-form-card">
   <div className="tailor-section-heading"><div><span className="tailor-eyebrow">Production record</span><h2>{resubmission?`Resubmit entry · ${resubmission.id}`:'New stitching entry'}</h2></div></div>
   <form className="form-grid production-form employee-entry-form tailor-entry-form" onSubmit={submit}>
    <Field label="Job order"><select required value={selectedAssignment?.key||''} onChange={event=>{const next=availableAssignments.find(item=>item.key===event.target.value);setForm(current=>({...current,jobId:next?.jobId||'',productIndex:String(next?.productIndex??0)}));setError('')}}><option value="">Select assigned job order</option>{availableAssignments.map(item=><option key={item.key} value={item.key}>{item.jobId} · {item.product.type}</option>)}</select></Field>
    <Field label="Customer"><input readOnly value={order?.customer||towelCustomer}/></Field>
    <Field label="Towel / product"><input readOnly value={product?.type||''}/></Field>
    <Field label="Production date"><input type="date" required value={form.date} onChange={event=>setForm(current=>({...current,date:event.target.value}))}/></Field>
    <Field label="Interval type"><select value={form.reportType} onChange={event=>setForm(current=>({...current,reportType:event.target.value,interval:event.target.value==='half-hourly'?'09:00–09:30':'09:00–10:00'}))}><option value="hourly">Hourly</option><option value="half-hourly">Half-hourly</option></select></Field>
    <Field label="Time interval"><select required value={form.interval} onChange={event=>setForm(current=>({...current,interval:event.target.value}))}>{intervals.map(interval=><option key={interval}>{interval}</option>)}</select></Field>
    <Field label="Production quantity (pieces)"><input type="number" min="1" step="1" required value={form.quantity} onChange={event=>setForm(current=>({...current,quantity:event.target.value}))}/></Field>
    <Field label="Towel dimensions"><input readOnly value={product?.dimensions||''}/></Field>
    <Field label="Stitch measurement"><input readOnly value={stitchMeasurementLabel(product?specificationStitch(product):'')}/></Field>
    <Field label="Assigned machine"><input readOnly value={validMachineAssignment?`${assignedMachineId} · ${assignedMachine.model}`:assignedMachineId||''}/></Field>
    <Field label="Remarks (optional)"><input value={form.remarks} onChange={event=>setForm(current=>({...current,remarks:event.target.value}))}/></Field>
    <div className="production-form-status"><span>Submission status</span><strong className="entry-status pending">Pending</strong><small>Supervisor approval is required before this quantity is counted as approved.</small></div>
    {assignmentIssue&&<div className="production-error" role="alert">{assignmentIssue}</div>}
    {error&&<div className="production-error" role="alert">{error}</div>}
    <div className="form-actions tailor-form-actions"><button type="button" className="tailor-secondary-button" onClick={()=>{setError('');if(resubmission)onCancelResubmission();setForm(resubmission?resetForm:current=>({...current,quantity:'',remarks:''}))}}>{resubmission?'Cancel resubmission':'Clear form'}</button><button className="tailor-primary-button" disabled={!selectedAssignment||!validMachineAssignment||!validStitchingStage}><Save size={16}/>{resubmission?'Resubmit for review':'Submit stitching entry'}</button></div>
   </form>
  </section>
  <div className="tailor-form-footer"><small>One entry is allowed for each tailor, job order, production date and time interval.</small><button className="tailor-text-button" onClick={()=>go('my-production')}>Review my production <ArrowUpRight size={14}/></button></div>
 </div>
}
function MyProduction({employee,entries,onResubmit}){
 const records=entries.filter(entry=>entry.employeeId===employee?.id).sort((a,b)=>latestSubmissionTime(b)-latestSubmissionTime(a));
 const totals=records.reduce((result,entry)=>{
  const key=entry.status.toLowerCase();
  result[key]=(result[key]||0)+Number(entry.quantity||0);
  result.submitted+=Number(entry.quantity||0);
  return result;
 },{submitted:0,pending:0,approved:0,returned:0});
 return <div className="portal-screen employee-portal">
  <PageHeading title="My Stitching" sub="Your production records, return reasons and approval history." tag="Tailor records"/>
  <div className="tailor-prototype-note">Only your records are shown. Return reasons, resubmission status and earlier review decisions remain in each entry's history.</div>
  <div className="tailor-history-summary"><article><small>Submitted</small><b>{fmt(totals.submitted)} pcs</b></article><article className="approved"><small>Approved</small><b>{fmt(totals.approved)} pcs</b></article><article className="pending"><small>Pending</small><b>{fmt(totals.pending)} pcs</b></article><article className="returned"><small>Returned</small><b>{fmt(totals.returned)} pcs</b></article></div>
  {records.length?<div className="table-wrap production-table-wrap tailor-history-wrap"><table className="production-table employee-record-table"><thead><tr><th>Entry / date</th><th>Job order / product</th><th>Machine / stage</th><th>Time interval</th><th>Quantity</th><th>Status / audit</th><th>Action</th></tr></thead><tbody>{records.map(entry=>{
   const submission=latestSubmissionEvent(entry);
   return <tr key={entry.id}>
    <td><b>{entry.id}</b><small>{entry.date}</small></td>
    <td><b>{entry.jobId}</b><small>{entry.towelType} · {entry.dimensions} · Stitch {stitchMeasurementLabel(entry.stitch)}</small></td>
    <td>{entry.machine}<small>{entry.stage||'Stage not specified'}</small></td>
    <td>{reportIntervalLabel(entry.reportType)}<small>{entry.interval}</small></td>
    <td>{fmt(entry.quantity)} pcs</td>
    <td>
     <span className={`tailor-entry-status ${entry.status.toLowerCase()}`}>{entry.status}</span>
     {entry.status==='Returned'&&<small className="entry-return-reason">{entry.history.filter(event=>event.action==='Returned').map(event=>event.reason).join(' · ')}</small>}
     {submission?.action==='Resubmitted'&&<small>Resubmitted · awaiting review</small>}
     <details className="entry-audit"><summary>Approval history ({entry.history.length})</summary><div>{entry.history.map((event,index)=><p key={`${entry.id}-audit-${index}`}><b>{event.action}</b> · {event.actor}<small>{event.at}</small>{event.reason&&<small className="entry-return-reason">Reason: {event.reason}</small>}</p>)}</div></details>
    </td>
    <td>{entry.status==='Returned'?<button className="tailor-secondary-button tailor-resubmit-button" onClick={()=>onResubmit(entry.id)}>Resubmit</button>:<small>—</small>}</td>
   </tr>;
  })}</tbody></table></div>:<div className="tailor-empty"><FileText size={23}/><b>No production entries yet</b><span>Your submitted entries will appear here after you record production.</span></div>}
 </div>
}
function SupervisorDashboard({employees,orders,entries,go}){
 const submitted=entries.reduce((total,entry)=>total+Number(entry.quantity||0),0);
 const approved=entries.filter(entry=>entry.status==='Approved').reduce((total,entry)=>total+Number(entry.quantity||0),0);
 const pending=entries.filter(entry=>entry.status==='Pending').length;
 const returned=entries.filter(entry=>entry.status==='Returned').length;
 const working=employees.filter(employee=>employee.workingStatus==='Working').length;
 return <div className="portal-screen supervisor-portal">
  <PageHeading title="Supervisor Dashboard" sub="Production and review overview for your assigned employees." tag="Illustrative supervisor preview"/>
  <div className="notice">Prototype supervisor view · all sample employees are assigned to Supervisor Demo. Only assigned employee records appear in monitoring and approval.</div>
  <div className="portal-summary-grid supervisor-stats"><Stat label="Assigned employees" value={employees.length}/><Stat label="Currently working" value={working}/><Stat label="Submitted production" value={`${fmt(submitted)} pcs`}/><Stat label="Approved production" value={`${fmt(approved)} pcs`}/><Stat label="Pending approvals" value={pending}/><Stat label="Returned entries" value={returned}/></div>
  <div className="supervisor-shortcuts"><button className="btn primary" onClick={()=>go('employee-monitoring')}><Users size={15}/> Monitor employees</button><button className="btn secondary" onClick={()=>go('supervisor-approval')}><ClipboardCheck size={15}/> Review production</button><button className="btn secondary" onClick={()=>go('production-handover')}><Workflow size={15}/> View handovers</button></div>
  <Panel title="Latest employee submissions"><div className="table-wrap"><table className="supervisor-activity-table"><thead><tr><th>Employee</th><th>Job order / product</th><th>Machine / stage</th><th>Quantity</th><th>Status</th></tr></thead><tbody>{[...entries].sort((a,b)=>latestSubmissionTime(b)-latestSubmissionTime(a)).slice(0,5).map(entry=><tr key={entry.id}><td>{entry.employeeName}<small>{entry.employeeId}</small></td><td>{entry.jobId}<small>{entry.towelType} · {entry.dimensions}</small></td><td>{entry.machine}<small>{entry.stage||'Stage not specified'}</small></td><td>{fmt(entry.quantity)} pcs</td><td><span className={`entry-status ${entry.status.toLowerCase()}`}>{entry.status}</span></td></tr>)}</tbody></table></div></Panel>
 </div>
}
function EmployeeMonitoring({employees,orders,entries,rateConfig}){
 const [selectedEmployeeId,setSelectedEmployeeId]=useState('');
 const selectedEmployee=employees.find(employee=>employee.id===selectedEmployeeId);
 const employeeEntries=entries.filter(entry=>entry.employeeId===selectedEmployeeId);
 if(selectedEmployee){
  const order=orders.find(item=>item.id===selectedEmployee.jobId);
  const todayEntries=employeeEntries.filter(entry=>entry.date===demoToday);
  const submitted=employeeEntries.reduce((total,entry)=>total+Number(entry.quantity||0),0);
  const approved=employeeEntries.filter(entry=>entry.status==='Approved').reduce((total,entry)=>total+Number(entry.quantity||0),0);
  const approvedToday=todayEntries.filter(entry=>entry.status==='Approved').reduce((total,entry)=>total+Number(entry.quantity||0),0);
  const pendingToday=todayEntries.filter(entry=>entry.status==='Pending').reduce((total,entry)=>total+Number(entry.quantity||0),0);
  const returnedToday=todayEntries.filter(entry=>entry.status==='Returned').reduce((total,entry)=>total+Number(entry.quantity||0),0);
  const dailyRate=calculateProductivityRate(approvedToday,selectedEmployee.target,rateConfig);
  return <div className="portal-screen supervisor-portal">
   <PageHeading title={`${selectedEmployee.name} · ${selectedEmployee.id}`} sub="Employee production activity and review history." action={<button className="btn secondary" onClick={()=>setSelectedEmployeeId('')}><ChevronLeft size={15}/> Back to employees</button>}/>
   <div className="two-col"><Panel title="Current assignment"><Line label="Job order" value={order?.id||'—'}/><Line label="Customer" value={order?.customer||'—'}/><Line label="Product" value={order?.specifications?.[0]?.type||'—'}/><Line label="Machine" value={selectedEmployee.machine}/><Line label="Production stage" value={selectedEmployee.stage}/></Panel><Panel title="Production summary"><Line label="Daily target" value={`${fmt(selectedEmployee.target)} pcs`}/><Line label="Submitted quantity · all records" value={`${fmt(submitted)} pcs`}/><Line label="Approved quantity · all records" value={`${fmt(approved)} pcs`}/><Line label="Approved today" value={`${fmt(approvedToday)} pcs (${Math.round(dailyRate.achievement)}%)`}/><Line label="Pending today" value={`${fmt(pendingToday)} pcs`}/><Line label="Returned today" value={`${fmt(returnedToday)} pcs`}/><Line label="Approved-only estimate today" value={formatCurrency(dailyRate.total)}/><Line label="Next-piece rate" value={`${formatCurrency(dailyRate.nextPieceRate)} / pc`}/><Line label="Working status" value={selectedEmployee.workingStatus}/></Panel></div>
   <Panel title="Production activity and approval history">{employeeEntries.length?<div className="table-wrap"><table className="supervisor-activity-table employee-activity-table"><thead><tr><th>Entry / submitted</th><th>Job order / product</th><th>Machine / stage</th><th>Interval / quantity</th><th>Status / audit</th></tr></thead><tbody>{employeeEntries.map(entry=>{const submission=latestSubmissionEvent(entry);return <tr key={entry.id}><td><b>{entry.id}</b><small>{entry.date}</small><small>{submission?.actor||entry.employeeName}</small><small>{submission?.at||'Submission time not recorded'}</small></td><td>{entry.jobId}<small>{entry.towelType} · {entry.dimensions} · Stitch {entry.stitch}</small></td><td>{entry.machine}<small>{entry.stage||'Stage not specified'}</small></td><td>{reportIntervalLabel(entry.reportType)} · {entry.interval}<small>{fmt(entry.quantity)} pcs</small></td><td><span className={`entry-status ${entry.status.toLowerCase()}`}>{entry.status}</span><details className="entry-audit"><summary>History ({entry.history.length})</summary><div>{entry.history.map((event,index)=><p key={`${entry.id}-supervisor-history-${index}`}><b>{event.action}</b> · {event.actor}<small>{event.at}</small>{event.reason&&<small className="entry-return-reason">Reason: {event.reason}</small>}</p>)}</div></details></td></tr>})}</tbody></table></div>:<div className="order-empty compact-empty"><b>No production entries for this employee yet</b></div>}</Panel>
  </div>;
 }
 return <div className="portal-screen supervisor-portal">
  <PageHeading title="Employee Monitoring" sub="Select an assigned employee to open their production activity."/>
  <div className="notice">Submitted quantities include entries in any review status; approved totals include only Approved entries.</div>
  <div className="employee-monitor-grid">{employees.map(employee=>{
   const ownEntries=entries.filter(entry=>entry.employeeId===employee.id);
   const latest=latestSubmittedEntry(ownEntries);
   const submitted=ownEntries.reduce((total,entry)=>total+Number(entry.quantity||0),0);
   const approved=ownEntries.filter(entry=>entry.status==='Approved').reduce((total,entry)=>total+Number(entry.quantity||0),0);
   const order=orders.find(item=>item.id===employee.jobId);
   return <button className="employee-monitor-card" key={employee.id} onClick={()=>setSelectedEmployeeId(employee.id)}><span className="employee-monitor-top"><b>{employee.name}</b><span>{employee.id}</span></span><span>{employee.machine} · {employee.stage}</span><span>{order?.id||'No job'} · {order?.specifications?.[0]?.type||'—'}</span><span className="employee-monitor-quantities"><span>Target <b>{fmt(employee.target)}</b></span><span>Submitted <b>{fmt(submitted)}</b></span><span>Approved <b>{fmt(approved)}</b></span></span><span className="employee-monitor-bottom"><span>{employee.workingStatus}</span><span className={`entry-status ${(latest?.status||'pending').toLowerCase()}`}>{latest?.status||'No entry'}</span></span><small>Open production activity <ArrowUpRight size={13}/></small></button>;
  })}</div>
 </div>;
}
function ProductionHandover({orders}){
 const activeOrders=orders.filter(order=>['In Production','Partially Completed','Ready for Production'].includes(order.status));
 return <div className="portal-screen supervisor-portal">
  <PageHeading title="Production Handover" sub="Illustrative quantities transferred between production stages." tag="Configurable workflow"/>
  <div className="notice">Production sequence is configurable by product and job order. These sample handovers do not assume one universal towel workflow and are not live production balances.</div>
  <div className="handover-workflow-list">{activeOrders.map(order=>{
   const quantities=illustrativeHandoverQuantities[order.id]||[];
   return <section className="panel handover-card" key={order.id}><div className="handover-card-heading"><div><h3>{order.id} · {order.customer}</h3><span>{order.specifications?.[0]?.type||'Towel'} · {order.specifications?.[0]?.dimensions||'Dimensions not specified'}</span></div><span className="tag">{order.stages.length} configured stages</span></div><div className="handover-flow">{order.stages.map((stage,index)=><React.Fragment key={`${order.id}-${stage}`}><div className="handover-stage"><span>{index+1}</span><b>{stage}</b></div>{index<order.stages.length-1&&<div className="handover-transition"><ArrowUpRight size={16}/><small>{fmt(quantities[index]||0)} pcs handed over</small></div>}</React.Fragment>)}</div><small className="handover-sample-note">Illustrative handover quantities · stage order may vary by product.</small></section>;
  })}</div>
 </div>
}
function PieceAnalysis({rateConfig,onSave}){
 const initialEditableRates=rateConfig.tiers.slice(1,-1).map(tier=>String(tier.rate));
 const [editableRates,setEditableRates]=useState(initialEditableRates);
 const [error,setError]=useState('');
 const [saved,setSaved]=useState(false);
 const saveRates=()=>{
  const parsed=editableRates.map(Number);
  const allRates=[rateConfig.basicRate,...parsed,rateConfig.maxRate];
  if(parsed.some(rate=>!Number.isFinite(rate))||allRates.some((rate,index)=>index>0&&rate<=allRates[index-1])){
   setError(`Intermediate rates must increase tier by tier, above ${formatCurrency(rateConfig.basicRate)} and below ${formatCurrency(rateConfig.maxRate)}.`);
   setSaved(false);
   return;
  }
  onSave({...rateConfig,tiers:rateConfig.tiers.map((tier,index)=>({...tier,rate:index===0?rateConfig.basicRate:index===rateConfig.tiers.length-1?rateConfig.maxRate:parsed[index-1]}))});
  setError('');
  setSaved(true);
 };
 const example=calculateProductivityRate(360,300,rateConfig);
 return <div className="portal-screen">
  <PageHeading title="Piece Rate Management" sub="Configure illustrative productivity-based rate tiers and review the approved-only calculation." tag="Prototype configuration"/>
  <div className="notice">Confirmed example policy: ₹0.80 basic rate for the ₹2 towel category and ₹1.20 maximum rate above 150% of target. Intermediate rates shown here are illustrative, editable prototype values—not confirmed factory policy. Estimates are for operational transparency only, not payroll or payment processing.</div>
  <div className="two-col rate-management-grid">
   <Panel title="Productivity rate tiers">
    <p className="rate-config-intro">Rates apply progressively to approved pieces within each achievement band. The basic rate and maximum threshold are fixed for this confirmed example; only intermediate rates can be edited.</p>
    <div className="rate-config-list">{rateConfig.tiers.map((tier,index)=><div className="rate-config-row" key={`${tier.from}-${tier.to}`}>
     <span><b>{tier.to===null?`Above ${tier.from}%`:`${tier.from}–${tier.to}%`}</b><small>{index===0?'Confirmed basic rate':index===rateConfig.tiers.length-1?'Confirmed maximum rate':'Illustrative · configurable'}</small></span>
     {index===0||index===rateConfig.tiers.length-1?<strong className="rate-config-fixed">{formatCurrency(tier.rate)} / piece</strong>:<label className="rate-config-input"><span>Rate / piece</span><input aria-label={`Rate for ${tier.from} to ${tier.to} percent tier`} type="number" min={rateConfig.basicRate} max={rateConfig.maxRate} step="0.01" value={editableRates[index-1]??''} onChange={event=>{setEditableRates(current=>current.map((value,rateIndex)=>rateIndex===index-1?event.target.value:value));setError('');setSaved(false)}}/></label>}
    </div>)}</div>
    {error&&<div className="production-error rate-config-error" role="alert">{error}</div>}
    {saved&&<p className="rate-config-saved" role="status">Illustrative rates saved in this prototype session and applied to employee estimates.</p>}
    <button className="btn primary rate-config-save" onClick={saveRates}>Save illustrative rates</button>
   </Panel>
   <Panel title="Progressive calculation example">
    <div className="rate-example-kpis"><span>Assigned target<b>300 pcs</b></span><span>Approved production<b>360 pcs · 120%</b></span><span>Calculated estimate<b>{formatCurrency(example.total)}</b></span></div>
    <div className="table-wrap rate-breakdown-wrap"><table className="rate-breakdown-table"><thead><tr><th>Tier</th><th>Pieces in tier</th><th>Rate</th><th>Amount</th></tr></thead><tbody>{example.breakdown.filter(tier=>tier.quantity>0).map(tier=><tr key={tier.from}><td>{tier.to===null?`Above ${tier.from}%`:`${tier.from}–${tier.to}%`}</td><td>{fmt(tier.quantity)}</td><td>{formatCurrency(tier.rate)}</td><td>{formatCurrency(tier.amount)}</td></tr>)}</tbody><tfoot><tr><th colSpan="3">Illustrative total</th><th>{formatCurrency(example.total)}</th></tr></tfoot></table></div>
    <p className="rate-example-note">Only the 60 pieces above the 300-piece (100%) threshold receive the next tier rate. The higher rate does not reprice the first 300 pieces.</p>
   </Panel>
  </div>
 </div>;
}
function ModulePlaceholder({page}){
 const config={
 employees:['Employee Management','Maintain employee profiles, role assignments and production history.',['Employee ID','Name','Designation','Joining date','Assigned machine','Status']],
 attendance:['Attendance & Hours','Track attendance, working hours and overtime as operational records.',['Employee','Date','In time','Out time','Working hours','Overtime']],
 machines:['Machine Management','Maintain the machine register, allocation and operating status.',['Machine ID','Machine type','Assigned employee','Current job','Status']],
 maintenance:['Repair & Maintenance','Report machine faults, record replaced components and follow repair status.',['Request ID','Machine','Issue / component','Priority','Assigned mechanic','Status']],
 inventory:['Inventory & Consumables','Track thread, needles, machine oil and other factory consumables.',['Item code','Consumable','Unit','Available stock','Reorder level','Status']],
 finished:['Finished Goods','Track quality-approved goods ready for dispatch.',['Job order','Customer','Product','QC approved','Dispatched','Available']],
 delivery:['Delivery & Dispatch','Record partial and completed deliveries against job orders.',['Dispatch ID','Job order','Customer','Date','Challan','Quantity','Status']],
 reports:['Reports & Analytics','Operational reports across production, quality, machines, employees and delivery.',['Employee-wise production','Machine-wise production','Job order progress','QC and rework summary','Material consumption','Delivery status']],
 settings:['Settings & Masters','Manage customer, supplier, product, stitch, machine, employee and access masters.',['Customer master','Supplier master','Towel type / design','Stitch specifications','Machine master','Roles and permissions']]
 };
 const [title,sub,items]=config[page]||['Module','Module overview',[]];
 return <><PageHeading title={title} sub={sub} tag="Next build increment"/><div className="notice">This module is scaffolded in React. Its workflows, validations and data persistence will be implemented incrementally after reviewing the corresponding reference screen.</div><Panel title={`${title} – planned screen elements`}><div className="planned-grid">{items.map(x=><div className="planned-item" key={x}><CheckCircle2 size={17}/>{x}</div>)}</div></Panel></>
}
function PageHeading({title,sub,action,tag}){return <div className="page-heading"><div><h2>{title}</h2><p>{sub}</p></div><div className="heading-right">{action}{tag&&<span className="tag">{tag}</span>}</div></div>}
function Stat({label,value}){return <div className="stat"><small>{label}</small><strong>{value}</strong></div>}
function MiniStat({label,value,tone='',icon}){return <div className={`mini-stat ${tone}`}><span>{icon}</span><div><small>{label}</small><b>{value}</b></div></div>}
function Panel({title,children}){return <section className="panel"><h3>{title}</h3>{children}</section>}
function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Line({label,value}){return <div className="line"><b>{label}</b><span>{value}</span></div>}
function Status({children}){return <span className="status">{children}</span>}
function DataTable({headers,rows}){return <div className="table-wrap"><table><thead><tr>{headers.map(h=><th key={String(h)}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>}
function Modal({title,onClose,children,wide=false,wizard=false}){return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className={`modal ${wide?'wide':''} ${wizard?'wizard-modal':''}`}><div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose}><X/></button></div>{children}</div></div>}

createRoot(document.getElementById('root')).render(<App/>);
