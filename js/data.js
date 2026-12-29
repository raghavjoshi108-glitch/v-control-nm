/**
 * V-CONTROL (NM) — Initial Distribution Dataset (Standalone)
 */
window.VCONTROL_SEED = {
  isDemoMode: true,
  company: 'V-CONTROL (NM)',
  ownerWhatsApp: '',
  closedMonths: [],
  claimCycle: '15d',
  tourStartDate: '2026-12-16',
  allowanceRates: { taPerKm: 4.5, daWithoutStay: 350, daWithStay: 600, fixedLodgeCost: 1200 },
  leaveRequests: [
    { id: 'LV-101', employee: 'Rakesh Gowda', fromDate: '2027-01-03', toDate: '2027-01-04', type: 'Casual', reason: 'Family function at Bidar', status: 'Pending', appliedOn: '2026-12-28' }
  ],
  voiceLang: 'kn-IN',
  syncIntervalSec: 120,
  collections7d: [95, 142, 118, 210, 175, 248, 192],
  employeesList: ['Rakesh Gowda', 'Santosh Kulkarni', 'Pradeep Shetty'],
  roles: [
    { id: 'owner', label: 'Owner (Employer)', name: 'Nagaraj Murthy', pin: '4821', access: ['dashboard', 'orderform', 'orders', 'tours', 'voice', 'dealers', 'godown', 'whatsapp', 'tally', 'monthclose', 'service', 'team', 'electricians', 'planner'] },
    { id: 'accounts', label: 'Accounts Desk', name: 'Kavitha Rao', pin: '3190', access: ['dashboard', 'orderform', 'orders', 'tours', 'dealers', 'whatsapp', 'tally', 'planner'] },
    { id: 'sales', label: 'Field Sales (Rakesh)', name: 'Rakesh Gowda', pin: '7742', access: ['dashboard', 'orderform', 'orders', 'tours', 'voice', 'dealers', 'godown', 'service', 'electricians', 'planner'] },
    { id: 'store', label: 'Godown Manager', name: 'Manjunath S', pin: '5518', access: ['orders', 'godown', 'service', 'tally'] }
  ],
  dealers: [
    { id: 'D-101', name: 'Sri Lakshmi Electricals', city: 'Kalaburagi', pin: '585101', phone: '+91 98450 11204', gstin: '29AABCS1429B1Z5', creditLimit: 450000, due: 382000, overdueDays: 42, creditDays: 30, risk: 'Critical', assignedEmployee: 'Rakesh Gowda' },
    { id: 'D-102', name: 'Kalyan Controls & Switchgear', city: 'Bidar', pin: '585401', phone: '+91 98801 44512', gstin: '29AAGCC5120K1Z2', creditLimit: 350000, due: 214500, overdueDays: 19, creditDays: 30, risk: 'High', assignedEmployee: 'Rakesh Gowda' },
    { id: 'D-103', name: 'Sharana Power Traders', city: 'Sedam', pin: '585222', phone: '+91 94480 33190', gstin: '29AAFCC8911M1Z8', creditLimit: 300000, due: 118000, overdueDays: 9, creditDays: 30, risk: 'Watch', assignedEmployee: 'Santosh Kulkarni' },
    { id: 'D-104', name: 'Bhima Enterprises', city: 'Yadgir', pin: '585201', phone: '+91 99002 67831', gstin: '29AABFS4410P1Z1', creditLimit: 400000, due: 64000, overdueDays: 0, creditDays: 30, risk: 'Healthy', assignedEmployee: 'Santosh Kulkarni' },
    { id: 'D-105', name: 'Deccan Voltages Pvt Ltd', city: 'Solapur', pin: '413001', phone: '+91 97401 88923', gstin: '27AADCM7721E1Z4', creditLimit: 500000, due: 296000, overdueDays: 34, creditDays: 30, risk: 'Critical', assignedEmployee: 'Pradeep Shetty' }
  ],
  electricians: [
    { id: 'E-201', name: 'Suresh Naik', area: 'Kalaburagi HO (585101)', phone: '+91 99801 23411', specialty: 'Industrial Panel Wiring', addedBy: 'Rakesh Gowda', status: 'Active' },
    { id: 'E-202', name: 'Praveen Kumar', area: 'Sedam, Kalaburagi (585222)', phone: '+91 97412 55098', specialty: 'Pump Starters', addedBy: 'Santosh Kulkarni', status: 'Active' },
    { id: 'E-203', name: 'Harish Bhat', area: 'Bidar HO (585401)', phone: '+91 94491 77234', specialty: '3-Phase MCB & DB', addedBy: 'Rakesh Gowda', status: 'Active' }
  ],
  products: [
    { sku: 'VC-MCB-32P', name: 'V-CONTROL 32A C-Curve DP MCB', category: 'V-control', unit: 'Nos', price: 485, stock: 184, reorderLevel: 60, hsn: '853620', godown: 'Main Godown - Kalaburagi' },
    { sku: 'VC-RCCB-40', name: '40A 30mA 4-Pole RCCB', category: 'V-control', unit: 'Nos', price: 2150, stock: 24, reorderLevel: 40, hsn: '853620', godown: 'Main Godown - Kalaburagi' },
    { sku: 'VC-STR-DOL', name: '3-Phase DOL Motor Starter (10HP)', category: 'Others', unit: 'Set', price: 1890, stock: 0, reorderLevel: 25, hsn: '853710', godown: 'Main Godown - Kalaburagi' },
    { sku: 'VC-CBL-25', name: 'FR-LSH 2.5 sqmm Copper Wire (90m)', category: 'Others', unit: 'Coil', price: 2340, stock: 112, reorderLevel: 50, hsn: '854449', godown: 'Bidar Branch' },
    { sku: 'VC-DB-12W', name: '12-Way TPN Double Door DB Box', category: 'Others', unit: 'Nos', price: 3120, stock: 16, reorderLevel: 20, hsn: '853810', godown: 'Bidar Branch' }
  ],
  orderStages: ['Order Placed', 'Billed (Tally)', 'Packed', 'Dispatch Ready', 'Delivered'],
  orders: [
    { id: 'ORD-2601', dealer: 'Sri Lakshmi Electricals', gstin: '29AABCS1429B1Z5', phone: '+91 98450 11204', isNewDealer: false, items: '20x DP MCB', lines: [{ name: 'V-CONTROL 32A C-Curve DP MCB', qty: 20, price: 485 }], amount: 11446, stage: 'Dispatch Ready', status: 'Approved', date: '2026-12-27' },
    { id: 'ORD-2602', dealer: 'Kalyan Controls & Switchgear', gstin: '29AAGCC5120K1Z2', phone: '+91 98801 44512', isNewDealer: false, items: '10x 40A RCCB', lines: [{ name: '40A 30mA 4-Pole RCCB', qty: 10, price: 2150 }], amount: 25370, stage: 'Packed', status: 'Approved', date: '2026-12-26' },
    { id: 'ORD-2603', dealer: 'Sharana Power Traders', gstin: '29AAFCC8911M1Z8', phone: '+91 94480 33190', isNewDealer: false, items: '15x Copper Wire', lines: [{ name: 'FR-LSH 2.5 sqmm Copper Wire (90m)', qty: 15, price: 2340 }], amount: 41418, stage: 'Billed (Tally)', status: 'Approved', date: '2026-12-25' }
  ],
  tours: [
    { id: 'TR-101', employee: 'Rakesh Gowda', date: '2026-12-27', period: 'Fortnight 2 (Dec 16–31)', stops: ['Kalaburagi HO (585101)', 'Sedam (585222)', 'Chittapur (585211)'], dealersVisited: ['Sri Lakshmi Electricals', 'Sharana Power Traders'], km: 134, taRate: 4.5, da: 350, stay: true, lodging: 1100, status: 'Pending Approval' },
    { id: 'TR-102', employee: 'Santosh Kulkarni', date: '2026-12-26', period: 'Fortnight 2 (Dec 16–31)', stops: ['Yadgir HO (585201)', 'Shahapur (585223)', 'Shorapur (585224)'], dealersVisited: ['Bhima Enterprises'], km: 158, taRate: 4.5, da: 350, stay: false, lodging: 0, status: 'Approved' }
  ],
  whatsappChats: [
    { id: 'WA-1', dealerId: 'D-101', unread: 2, messages: [{ from: 'dealer', text: 'Sir, please confirm dispatch time for ORD-2601.', time: '09:42 AM' }, { from: 'us', text: 'ORD-2601 is Dispatch Ready. Kindly clear ₹1,50,000 overdue before gate pass.', time: '09:48 AM', receipt: 'read' }] },
    { id: 'WA-2', dealerId: 'D-105', unread: 1, messages: [{ from: 'us', text: 'Reminder from V-CONTROL (NM): ₹2,96,000 balance overdue by 34 days.', time: '08:30 AM', receipt: 'delivered' }] }
  ],
  waTemplates: [
    'Namaskara {{dealer}}, your pending balance as per Tally is ₹{{due}}. Kindly share payment update.',
    'Order update from V-CONTROL (NM): Shipment is packed and ready for dispatch.',
    'Thank you for your payment! Your ledger has been updated in Tally Prime.'
  ],
  triageItems: [
    { id: 'TR-1', priority: 'High', title: 'Approve credit hold override — Sri Lakshmi Electricals', detail: '₹3.82L due (42 days). RTGS of ₹1.2L promised.', action: 'Approve' },
    { id: 'TR-2', priority: 'High', title: 'Restock 3-Phase DOL Motor Starter (0 in stock)', detail: 'Out-of-stock guard active on dealer order form.', action: 'Acknowledge' },
    { id: 'TR-3', priority: 'Medium', title: 'Verify Tally Prime morning voucher sync', detail: '14 sales vouchers & 6 receipts queued for check.', action: 'Verify' }
  ],
  tickets: [
    { id: 'TKT-801', dealer: 'Kalyan Controls & Switchgear', issue: 'RCCB test button stuck on 2 units', status: 'Open', priority: 'High', assigned: 'Manjunath S' },
    { id: 'TKT-802', dealer: 'Sharana Power Traders', issue: 'GST invoice HSN revision requested', status: 'In Progress', priority: 'Medium', assigned: 'Kavitha Rao' },
    { id: 'TKT-803', dealer: 'Bhima Enterprises', issue: 'Replacement DB door latch delivered', status: 'Resolved', priority: 'Low', assigned: 'Rakesh Gowda' }
  ],
  plannerEvents: [
    { id: 'PL-1', date: '2026-12-27', time: '08:00', type: 'Briefing', title: 'Automated Kannada Voice Briefing (Auto-clears 23:59 IST)' },
    { id: 'PL-2', date: '2026-12-27', time: '11:30', type: 'Collection', title: 'Follow up ₹1.2L RTGS — Sri Lakshmi Electricals' },
    { id: 'PL-3', date: '2026-12-28', time: '10:00', type: 'Visit', title: 'Rakesh Gowda route: Kalaburagi → Sedam → Chittapur' },
    { id: 'PL-4', date: '2026-12-29', time: '14:00', type: 'Restock', title: 'Receive DOL Motor Starter shipment (Main Godown)' }
  ]
};

window.createEmptyVControlState = function (preserveRoles, preserveEmployees, preserveOwnerWa, preserveClosed) {
  return {
    isDemoMode: false,
    company: 'V-CONTROL (NM)',
    ownerWhatsApp: preserveOwnerWa || '',
    closedMonths: Array.isArray(preserveClosed) ? preserveClosed : [],
    claimCycle: '15d',
    tourStartDate: new Date().toISOString().slice(0, 10),
    allowanceRates: { taPerKm: 4.5, daWithoutStay: 350, daWithStay: 600, fixedLodgeCost: 1200 },
    leaveRequests: [],
    voiceLang: 'kn-IN',
    syncIntervalSec: 120,
    collections7d: [0, 0, 0, 0, 0, 0, 0],
    employeesList: Array.isArray(preserveEmployees) && preserveEmployees.length ? preserveEmployees : ['Rakesh Gowda'],
    roles: Array.isArray(preserveRoles) && preserveRoles.length
      ? preserveRoles
      : JSON.parse(JSON.stringify(window.VCONTROL_SEED.roles)),
    dealers: [],
    electricians: [],
    products: [],
    orderStages: ['Order Placed', 'Billed (Tally)', 'Packed', 'Dispatch Ready', 'Delivered'],
    orders: [],
    tours: [],
    whatsappChats: [],
    waTemplates: [
      'Namaskara {{dealer}}, your pending balance as per Tally is ₹{{due}}. Kindly share payment update.',
      'Order update from V-CONTROL (NM): Shipment is packed and ready for dispatch.',
      'Thank you for your payment! Your ledger has been updated in Tally Prime.'
    ],
    triageItems: [],
    tickets: [],
    plannerEvents: []
  };
};

