import React, { useMemo, useState } from 'react';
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
const titles = Object.fromEntries(navItems.map(([label,key])=>[key,label]));
const fmt = n => Number(n||0).toLocaleString('en-IN');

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

function App(){
 const [page,setPage]=useState('dashboard');
 const [mobileNav,setMobileNav]=useState(false);
 const [machines,setMachines]=useState(initialMachines);
 const [selected,setSelected]=useState(5);
 const [detailTab,setDetailTab]=useState('Live Details');
 const [orders,setOrders]=useState(initialOrders);
 const [receipts,setReceipts]=useState(initialReceipts);
 const [showOrder,setShowOrder]=useState(false);
 const [showReceipt,setShowReceipt]=useState(false);
 const [search,setSearch]=useState('');
 const [receiptForm,setReceiptForm]=useState({supplier:'',job:'',date:'',material:'',bill:'',qty:'',source:'Customer supplied'});
 const [toast,setToast]=useState('');
 const activeMachine=machines.find(m=>m.no===selected) || machines[0];
 const counts=useMemo(()=>machines.reduce((a,m)=>(a[m.status]=(a[m.status]||0)+1,a),{}),[machines]);
 const notify=msg=>{setToast(msg);window.setTimeout(()=>setToast(''),2500)};
 const go=key=>{setPage(key);setMobileNav(false);setShowOrder(false);setShowReceipt(false)};
 const saveOrder=order=>{setOrders(current=>[order,...current]);setShowOrder(false);notify(`${order.id} saved in this prototype.`)};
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
 return <div className="app">
  <aside className={`sidebar ${mobileNav?'open':''}`}>
   <div className="brand"><span className="brand-icon">🧵</span><div><b>TOWEL<br/>PRO®</b><small>Garment &amp; Towel<br/>Manufacturing System</small></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
   <nav>{navItems.map(([label,key,Icon])=><button key={key} className={page===key?'nav-link active':'nav-link'} onClick={()=>go(key)}><Icon size={18}/><span>{label}</span></button>)}</nav>
  </aside>
  {mobileNav&&<div className="scrim" onClick={()=>setMobileNav(false)}/>}
  <main className="main">
   <header className="topbar"><button className="menu-btn" onClick={()=>setMobileNav(true)}><Menu/></button><h1>{titles[page]||'TOWEL PRO'}</h1><div className="top-meta"><span><CalendarDays size={15}/> Sun, 06 Dec 2026</span><span>Shift: General</span><b className={page==='floor'?'live':'demo'}><i/> {page==='floor'?'Live':'Demo'}</b></div></header>
   <div className="content">
    {page==='dashboard'&&<Dashboard go={go} machines={machines} orders={orders} receipts={receipts}/>}
    {page==='floor'&&<ProductionFloor machines={machines} setMachines={setMachines} selected={selected} setSelected={setSelected} active={activeMachine} counts={counts} detailTab={detailTab} setDetailTab={setDetailTab} notify={notify}/>}
    {page==='orders'&&<Orders orders={orders} onAdd={()=>setShowOrder(true)} onUpdateStatus={updateOrderStatus} onUpdateType={updatePreConfirmationType} onConfirm={confirmOrder} onUpdateMaterials={updateOrderMaterials}/>}
    {page==='materials'&&<Materials receipts={receipts} search={search} setSearch={setSearch} onAdd={()=>setShowReceipt(true)}/>}
    {page==='piece'&&<PieceAnalysis/>}
    {!['dashboard','floor','orders','materials','piece'].includes(page)&&<ModulePlaceholder page={page}/>}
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
const stitchOptions=['1/4','1/2','3/4'];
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
function Orders({orders,onAdd,onUpdateStatus,onUpdateType,onConfirm,onUpdateMaterials}){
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
 if(selectedOrder)return <JobOrderDetails order={selectedOrder} onBack={()=>setSelectedId(null)} onUpdateStatus={onUpdateStatus} onUpdateType={onUpdateType} onConfirm={confirmSelectedOrder} onUpdateMaterials={onUpdateMaterials} onGenerateBatchId={date=>generateBatchId(orders,date)}/>;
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
 const [stagesCustomized,setStagesCustomized]=useState(false);
 const [draft,setDraft]=useState(()=>({
  customer:'',contactPerson:'',customerReference:'',recordType:'Draft',orderDate:demoToday,dueDate:'',plannedCompletionDate:'',
  productionModel:'Own Manufacturing',machineAssignments:'',batchId:'',
  specifications:[{lineId:1,type:'Bath Towel',length:'',width:'',dimensionUnit:'cm',gsm:'',colour:'',fabric:'',design:'',borders:'',branding:'',packaging:'',stitches:[],quantity:''}],
  materials:[],stages:suggestedStages('Own Manufacturing'),
 }));
 const patch=change=>setDraft(current=>({...current,...change}));
 const updateSpecification=(lineId,key,value)=>setDraft(current=>({...current,specifications:current.specifications.map(line=>line.lineId===lineId?{...line,[key]:value}:line)}));
 const updateMaterial=(lineId,key,value)=>setDraft(current=>({...current,materials:current.materials.map(line=>line.lineId===lineId?{...line,[key]:value,...(key==='type'?{unit:defaultMaterialUnit(value)}:{})}:line)}));
 const addSpecification=()=>setDraft(current=>({...current,specifications:[...current.specifications,{lineId:Math.max(0,...current.specifications.map(line=>line.lineId))+1,type:'Bath Towel',length:'',width:'',dimensionUnit:'cm',gsm:'',colour:'',fabric:'',design:'',borders:'',branding:'',packaging:'',stitches:[],quantity:''}]}));
 const addMaterial=()=>setDraft(current=>({...current,materials:[...current.materials,{lineId:Math.max(0,...current.materials.map(line=>line.lineId))+1,type:'Yarn / raw materials',description:'',quantity:'',receivedQuantity:'0',unit:defaultMaterialUnit('Yarn / raw materials'),ownership:current.productionModel==='Customer-Supplied Processing'?'Customer-Owned':'Factory-Owned',source:current.productionModel==='Customer-Supplied Processing'?'Direct receipt against Job Order':'Allocate from Existing Inventory',expectedReceiptDate:''}]}));
 const plannedQuantity=draft.specifications.reduce((total,line)=>total+(Number(line.quantity)||0),0);
 const validateStep=()=>{
  if(step===0&&(!draft.customer.trim()||!draft.orderDate))return 'Enter the customer and job order date to continue.';
  if(step===1&&draft.specifications.some(line=>!line.type||Number(line.length)<=0||Number(line.width)<=0||Number(line.quantity)<=0))return 'Enter a towel type, positive length and width, and a quantity greater than zero for every specification.';
  if(step===3&&draft.materials.some(line=>!line.quantity||Number(line.quantity)<=0))return 'Enter an expected quantity greater than zero for each material requirement, or remove that line.';
  if(step===4&&!draft.stages.length)return 'Select at least one production stage.';
  return '';
 };
 const next=()=>{
  const validation=validateStep();
  if(validation){setError(validation);return;}
  setError('');
  if(step===3&&!stagesCustomized)patch({stages:suggestedStages(draft.productionModel,draft.materials)});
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
  if(recordType==='Confirmed'&&!draft.stages.length){
   setError('Select at least one production stage before confirming.');
   setStep(4);
   return;
  }
  const year=(draft.orderDate||demoToday).slice(0,4);
  const prefix=recordType==='Confirmed'?'JO':recordType==='Enquiry'?'ENQ':recordType==='Forecast'?'FC':'DFT';
  const sequence=orders.filter(order=>order.id.startsWith(`${prefix}-${year}-`)).reduce((max,order)=>Math.max(max,Number(order.id.split('-').pop())||0),0)+1;
  const id=`${prefix}-${year}-${String(sequence).padStart(3,'0')}`;
  const status=recordType!=='Confirmed'?null:materials.some(line=>materialQuantities(line).pending>0)?'Awaiting Material':'Ready for Production';
  const owners=[...new Set(materials.map(line=>line.ownership))];
  const order={
   id,...draft,recordType,materials,materialOwnership:owners.length>1?'Mixed':owners[0]||'Not specified',qty:plannedQuantity,plannedQuantity,completed:0,status,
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
   {step===0&&<section className="wizard-section"><div className="wizard-intro"><h3>Customer / party details</h3><p>Identify the customer or exporter and their order reference.</p></div>
    <div className="wizard-form-grid">
     <Field label="Customer / exporter *"><input autoFocus value={draft.customer} onChange={event=>patch({customer:event.target.value})} placeholder="Textile company, trader or wholesaler"/></Field>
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
     <div className="stitch-options"><b>Stitching specifications</b>{stitchOptions.map(stitch=><label key={stitch}><input type="checkbox" checked={line.stitches.includes(stitch)} onChange={event=>updateSpecification(line.lineId,'stitches',event.target.checked?[...line.stitches,stitch]:line.stitches.filter(item=>item!==stitch))}/><span>{stitch}</span></label>)}</div>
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
    <div className="choice-block"><b>Production model</b><div className="choice-grid">{productionModels.map(model=><label className={`choice-card ${draft.productionModel===model?'selected':''}`} key={model}><input type="radio" name="productionModel" checked={draft.productionModel===model} onChange={()=>{setStagesCustomized(false);patch({productionModel:model,stages:suggestedStages(model,draft.materials)})}}/><span><b>{model}</b><small>{model==='Own Manufacturing'?'Factory manages the route from raw materials to finished towels.':model==='Customer-Supplied Processing'?'Customer supplies semi-finished material; select only the remaining processes.':'Factory-owned and customer-owned inputs are combined.'}</small></span></label>)}</div></div>
    <div className="wizard-hint"><Workflow size={17}/><span>The suggested stages adapt to the selected model and input form. You can adjust them in Production Planning.</span></div>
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
   {step===4&&<section className="wizard-section"><div className="wizard-intro"><h3>Production planning</h3><p>Plan only the stages applicable to this model and material form.</p></div>
    <div className="plan-summary"><span><Layers size={18}/></span><div><small>Total planned quantity</small><b>{fmt(plannedQuantity)} pieces</b></div><small>Based on specification lines</small></div>
    <div className="wizard-form-grid">
     <Field label="Planned completion date (required to confirm)"><input type="date" value={draft.plannedCompletionDate} onChange={event=>patch({plannedCompletionDate:event.target.value,dueDate:draft.dueDate||event.target.value})}/></Field>
     <Field label="Machine assignments (optional)"><input value={draft.machineAssignments} onChange={event=>patch({machineAssignments:event.target.value})} placeholder="e.g. M-05, M-06"/></Field>
     <Field label="Batch ID (required to confirm)"><div className="batch-id-control"><input value={draft.batchId} onChange={event=>patch({batchId:event.target.value})} placeholder="Enter or generate a batch ID"/><button type="button" className="btn secondary" onClick={()=>patch({batchId:generateBatchId(orders,draft.orderDate)})}>Generate</button></div></Field>
    </div>
    <div className="choice-block stage-choice-block"><div className="stage-heading"><b>Applicable production stages</b><button className="text-button" onClick={()=>{setStagesCustomized(false);patch({stages:suggestedStages(draft.productionModel,draft.materials)})}}>Use suggested stages</button></div><div className="stage-choice-grid">{orderStages.map(stage=><label className={`stage-choice ${draft.stages.includes(stage)?'checked':''}`} key={stage}><input type="checkbox" checked={draft.stages.includes(stage)} onChange={event=>{setStagesCustomized(true);patch({stages:event.target.checked?[...draft.stages,stage]:draft.stages.filter(item=>item!==stage)})}}/><span>{stage}</span></label>)}</div></div>
    {draft.productionModel==='Customer-Supplied Processing'&&<div className="wizard-hint"><Workflow size={17}/><span>Customer-supplied processing may start at cutting, stitching or finishing. Do not select upstream stages unless they apply to the supplied form.</span></div>}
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
   <Panel title="Customer / party"><Line label="Customer / exporter" value={draft.customer}/><Line label="Contact person" value={draft.contactPerson||'—'}/><Line label="Customer reference" value={draft.customerReference||'—'}/><Line label="Job order date" value={displayDate(draft.orderDate)}/><Line label="Completion date" value={displayDate(draft.dueDate)}/></Panel>
   <Panel title="Production plan"><Line label="Record stage" value={draft.recordType==='Draft'?'Draft · pre-confirmation':`${draft.recordType} · pre-confirmation`}/><Line label="Production model" value={draft.productionModel}/><Line label="Planned quantity" value={`${fmt(plannedQuantity)} pieces`}/><Line label="Planned completion" value={displayDate(draft.plannedCompletionDate)}/><Line label="Machines" value={draft.machineAssignments||'Not assigned'}/><Line label="Batch" value={draft.batchId||'Not assigned'}/><Line label="Stages" value={draft.stages.length?draft.stages.join(' → '):'No stages selected'}/></Panel>
  </div>
  <Panel title={`Towel specifications (${draft.specifications.length})`}><div className="review-spec-list">{draft.specifications.map((line,index)=><div key={line.lineId}><b>{index+1}. {line.type} · {specificationDimensions(line)}</b><span>{fmt(line.quantity)} pcs · {line.gsm||'GSM not set'} GSM · {line.colour||'Colour not set'} · {line.fabric||'Fabric not set'}</span><small>{[line.design,line.borders,line.branding,line.packaging].filter(Boolean).join(' · ')||'No additional finishing details'}</small><small>Stitching: {line.stitches.length?line.stitches.join(', '):'Not specified'}</small></div>)}</div></Panel>
  <Panel title={`Material requirements (${materialLines.length})`}>{materialLines.length?<div className="review-material-list">{materialLines.map((line,index)=>{const amounts=materialQuantities(line);return <div key={line.lineId}><span><b>{line.type}</b><small>{line.description||'Description not entered'}</small></span><span>{fmt(amounts.expected)} {line.unit} required</span><OwnerBadge owner={line.ownership}/><span>{line.source}</span><span>{fmt(amounts.received)} received / available · {fmt(amounts.pending)} pending{line.expectedReceiptDate?` · ETA ${displayDate(line.expectedReceiptDate)}`:''}</span></div>})}</div>:<p className="muted">No material requirements recorded.</p>}<Line label="Material ownership summary" value={ownerships.length>1?'Mixed':ownerships[0]||'Not specified'}/>{warnings.length>0&&<div className="material-warning-list" role="status"><b>Material information to review</b>{warnings.map((warning,index)=><span key={index}>{warning}</span>)}</div>}</Panel>
 </section>;
}

function OwnerBadge({owner}){
 const normalized=(owner||'').toLowerCase();
 const type=normalized.includes('customer')?'customer':normalized==='mixed'?'mixed':'factory';
 return <span className={`owner-badge owner-${type}`}>{owner||'Not specified'}</span>;
}

function JobOrderDetails({order,onBack,onUpdateStatus,onUpdateType,onConfirm,onUpdateMaterials,onGenerateBatchId}){
 const [tab,setTab]=useState('Overview');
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
  {tab==='Specifications'&&<div className="job-tab-content"><div className="detail-spec-grid">{order.specifications.map((line,index)=><section className="detail-spec-card" key={`${order.id}-spec-${index}`}><div className="detail-spec-title"><span>Line {index+1}</span><h3>{line.type}</h3><b>{fmt(line.quantity)} pcs</b></div><div className="spec-detail-grid"><Line label="Dimensions" value={line.dimensions||'—'}/><Line label="GSM" value={line.gsm||'—'}/><Line label="Colour" value={line.colour||'—'}/><Line label="Stitching" value={line.stitches?.length?line.stitches.join(', '):'Not specified'}/><Line label="Fabric / weave" value={line.fabric||'—'}/><Line label="Design" value={line.design||'—'}/><Line label="Borders / edge" value={line.borders||'—'}/><Line label="Branding" value={line.branding||'—'}/><Line label="Packaging" value={line.packaging||'—'}/></div></section>)}</div></div>}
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
  {tab==='Production Workflow'&&<div className="job-tab-content"><div className="workflow-summary"><b>{order.recordType==='Confirmed'?order.status:'Pre-confirmation'}</b><span>{order.stages.length} planned stages · {fmt(order.qty)} pieces</span></div><div className="workflow-list">{order.stages.map((stage,index)=>{const completed=order.status==='Completed'||(order.completed>0&&index<Math.max(1,Math.floor(progress/20)));const current=!completed&&order.status==='In Production'&&index===Math.min(order.stages.length-1,Math.floor(progress/20));return <div className={`workflow-stage ${completed?'done':''} ${current?'current':''}`} key={`${order.id}-stage-${stage}`}><span>{completed?<CheckCircle2 size={17}/>:index+1}</span><div><b>{stage}</b><small>{completed?'Illustrative stage complete':current?'In progress':'Planned'}</small></div></div>})}</div><p className="muted">Workflow progress is illustrative and does not update production records.</p></div>}
  {tab==='Quality'&&<div className="job-tab-content"><div className="quality-kpis"><OrderKpi label="Inspected" value={fmt(quality.inspected)} Icon={ClipboardCheck} tone="blue"/><OrderKpi label="Approved" value={fmt(quality.approved)} Icon={CheckCircle2} tone="green"/><OrderKpi label="Rework" value={fmt(quality.rework)} Icon={Wrench} tone="amber"/><OrderKpi label="Rejected" value={fmt(quality.rejected)} Icon={AlertTriangle} tone="red"/><OrderKpi label="Ready for delivery" value={`${fmt(readyForDelivery)} pcs`} Icon={Truck} tone="blue"/></div><div className="notice">Quality figures are sample data for review only. QC approvals are not connected to production entries.</div></div>}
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
function PieceAnalysis(){
 return <><PageHeading title="Employee Production Analysis" sub="Employee-wise and stitch-wise approved production quantities."/><div className="notice">Production quantities and configured piece-rate references are for operational analysis only. No payroll or payment functionality is included.</div>
  <div className="two-col"><Panel title="Production Profile"><Line label="Employee" value="Priya S (E002)"/><Line label="Role / Section" value="Stitching Operator · L01"/><Line label="Assigned Machine" value="M-05 (DDL-8700)"/><Line label="Job Order" value="JO-2026-001"/></Panel><Panel title="Stitch Rate Reference"><DataTable headers={['Stitch','Description','Rate / piece']} rows={ [['6 mm','Narrow Hem Stitch','₹1.00'],['8 mm','Standard Stitch','₹1.20'],['10 mm','Wide Stitch','₹1.10']]}/></Panel></div>
  <div className="stats four"><Stat label="Working days" value="26"/><Stat label="Present days" value="25"/><Stat label="Working hours" value="192 hrs"/><Stat label="Approved pieces" value="2,430"/></div>
  <Panel title="Stitch-wise Production Details"><DataTable headers={['Stitch type','Item','Approved qty','Rate reference','Production value (analysis)']} rows={ [['6 mm','Narrow Hem',850,'₹1.00','₹850'],['8 mm','Standard Stitch',930,'₹1.20','₹1,116'],['10 mm','Wide Stitch',650,'₹1.10','₹715'],[<b>Total</b>,'',<b>2,430</b>,'',<b>₹2,681</b>] ]}/></Panel>
 </>
}
function ModulePlaceholder({page}){
 const config={
 production:['Production Entry','Record employee output by job order, machine, towel type, stitch specification and time period.',['Employee','Machine','Job order','Item / stitch','Hourly / half-day / daily quantity','Supervisor review status']],
 employees:['Employee Management','Maintain employee profiles, role assignments and production history.',['Employee ID','Name','Designation','Joining date','Assigned machine','Status']],
 attendance:['Attendance & Hours','Track attendance, working hours and overtime as operational records.',['Employee','Date','In time','Out time','Working hours','Overtime']],
 machines:['Machine Management','Maintain the machine register, allocation and operating status.',['Machine ID','Machine type','Assigned employee','Current job','Status']],
 maintenance:['Repair & Maintenance','Report machine faults, record replaced components and follow repair status.',['Request ID','Machine','Issue / component','Priority','Assigned mechanic','Status']],
 inventory:['Inventory & Consumables','Track thread, needles, machine oil and other factory consumables.',['Item code','Consumable','Unit','Available stock','Reorder level','Status']],
 quality:['QC & Approval','Record approved, rework and rejected quantities against submitted production.',['Entry ID','Job order','Submitted','Approved','Rework','Rejected']],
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
