/**
 * V-CONTROL (NM) — Initial Distribution Dataset
 * Domain: Electrical switchgear, control panels, cables & hardware distribution (Karnataka)
 */
window.VCONTROL_SEED = {
  company: 'V-CONTROL (NM)',
  syncIntervalSec: 30,
  roles: [
    { id: 'owner', label: 'Owner (Employer)', name: 'Nagaraj Murthy', pin: '4821', access: ['dashboard', 'dealers', 'orders', 'godown', 'whatsapp', 'briefing', 'service', 'team', 'employees', 'tally', 'electricians', 'planner'] },
    { id: 'accounts', label: 'Accounts Desk', name: 'Kavitha Rao', pin: '3190', access: ['dashboard', 'dealers', 'orders', 'whatsapp', 'tally', 'employees', 'planner'] },
    { id: 'sales', label: 'Field Sales Exec', name: 'Rakesh Gowda', pin: '7742', access: ['dealers', 'orders', 'godown', 'service', 'employees', 'electricians', 'planner'] },
    { id: 'store', label: 'Godown Manager', name: 'Manjunath S', pin: '5518', access: ['orders', 'godown', 'service', 'tally'] }
  ],
  dealers: [
    { id: 'D-101', name: 'Sri Lakshmi Electricals', city: 'Mysuru', phone: '+91 98450 11204', gstin: '29AABCS1429B1Z5', creditLimit: 450000, due: 382000, overdueDays: 42, creditDays: 30, risk: 'Critical', lastOrder: '2026-12-21', ledgerBalance: -382000 },
    { id: 'D-102', name: 'Cauvery Controls & Switchgear', city: 'Mandya', phone: '+91 98801 44512', gstin: '29AAGCC5120K1Z2', creditLimit: 350000, due: 214500, overdueDays: 19, creditDays: 30, risk: 'High', lastOrder: '2026-12-24', ledgerBalance: -214500 },
    { id: 'D-103', name: 'Chamundi Power Traders', city: 'Hassan', phone: '+91 94480 33190', gstin: '29AAFCC8911M1Z8', creditLimit: 300000, due: 118000, overdueDays: 9, creditDays: 30, risk: 'Watch', lastOrder: '2026-12-26', ledgerBalance: -118000 },
    { id: 'D-104', name: 'Sharavathi Enterprises', city: 'Shivamogga', phone: '+91 99002 67831', gstin: '29AABFS4410P1Z1', creditLimit: 400000, due: 64000, overdueDays: 0, creditDays: 30, risk: 'Healthy', lastOrder: '2026-12-25', ledgerBalance: -64000 },
    { id: 'D-105', name: 'Malnad Voltages Pvt Ltd', city: 'Chikkamagaluru', phone: '+91 97401 88923', gstin: '29AADCM7721E1Z4', creditLimit: 500000, due: 296000, overdueDays: 34, creditDays: 30, risk: 'Critical', lastOrder: '2026-12-18', ledgerBalance: -296000 },
    { id: 'D-106', name: 'Deccan Wire House', city: 'Tumakuru', phone: '+91 98441 50219', gstin: '29AAECD2234R1Z9', creditLimit: 250000, due: 42000, overdueDays: 0, creditDays: 30, risk: 'Healthy', lastOrder: '2026-12-27', ledgerBalance: -42000 }
  ],
  electricians: [
    { id: 'E-201', name: 'Suresh Naik', area: 'Vijayanagar, Mysuru', phone: '+91 99801 23411', specialty: 'Industrial Panel Wiring', points: 420, status: 'Active' },
    { id: 'E-202', name: 'Praveen Kumar', area: 'Mandya Town', phone: '+91 97412 55098', specialty: 'Agricultural Pump Starters', points: 315, status: 'Active' },
    { id: 'E-203', name: 'Harish Bhat', area: 'Hassan Industrial Area', phone: '+91 94491 77234', specialty: '3-Phase MCB & DB', points: 280, status: 'Active' },
    { id: 'E-204', name: 'Deepak M', area: 'Shivamogga Bypass', phone: '+91 96112 88321', specialty: 'Commercial Wiring', points: 165, status: 'Onboarding' }
  ],
  products: [
    { sku: 'VC-MCB-32P', name: 'V-CONTROL 32A C-Curve DP MCB', category: 'Switchgear', unit: 'Nos', price: 485, stock: 184, reorderLevel: 60, hsn: '853620', godown: 'Main Godown - Peenya' },
    { sku: 'VC-RCCB-40', name: '40A 30mA 4-Pole RCCB', category: 'Switchgear', unit: 'Nos', price: 2150, stock: 24, reorderLevel: 40, hsn: '853620', godown: 'Main Godown - Peenya' },
    { sku: 'VC-STR-DOL', name: '3-Phase DOL Motor Starter (10HP)', category: 'Starters', unit: 'Set', price: 1890, stock: 0, reorderLevel: 25, hsn: '853710', godown: 'Main Godown - Peenya' },
    { sku: 'VC-CBL-25', name: 'FR-LSH 2.5 sqmm Copper Wire (90m)', category: 'Cables', unit: 'Coil', price: 2340, stock: 112, reorderLevel: 50, hsn: '854449', godown: 'Godown B - Mysuru Hub' },
    { sku: 'VC-DB-12W', name: '12-Way TPN Double Door DB Box', category: 'Enclosures', unit: 'Nos', price: 3120, stock: 16, reorderLevel: 20, hsn: '853810', godown: 'Godown B - Mysuru Hub' },
    { sku: 'VC-CHG-63', name: '63A Automatic Changeover Switch', category: 'Switchgear', unit: 'Nos', price: 4650, stock: 54, reorderLevel: 20, hsn: '853650', godown: 'Main Godown - Peenya' }
  ],
  orders: [
    { id: 'ORD-2601', dealerId: 'D-101', dealer: 'Sri Lakshmi Electricals', items: '20x DP MCB, 10x Changeover', amount: 56200, stage: 'Dispatch Ready', date: '2026-12-26', assignedTo: 'Manjunath S' },
    { id: 'ORD-2602', dealerId: 'D-102', dealer: 'Cauvery Controls & Switchgear', items: '15x 40A RCCB, 8x DB Box', amount: 57210, stage: 'Packed', date: '2026-12-26', assignedTo: 'Manjunath S' },
    { id: 'ORD-2603', dealerId: 'D-103', dealer: 'Chamundi Power Traders', items: '30x Copper Wire Coil', amount: 70200, stage: 'Billed (Tally)', date: '2026-12-25', assignedTo: 'Kavitha Rao' },
    { id: 'ORD-2604', dealerId: 'D-105', dealer: 'Malnad Voltages Pvt Ltd', items: '25x DP MCB, 12x DB Box', amount: 49565, stage: 'Order Placed', date: '2026-12-27', assignedTo: 'Rakesh Gowda' },
    { id: 'ORD-2605', dealerId: 'D-104', dealer: 'Sharavathi Enterprises', items: '10x Changeover Switch', amount: 46500, stage: 'Delivered', date: '2026-12-23', assignedTo: 'Rakesh Gowda' }
  ],
  orderStages: ['Order Placed', 'Billed (Tally)', 'Packed', 'Dispatch Ready', 'Delivered'],
  whatsappChats: [
    {
      id: 'WA-1', dealerId: 'D-101', unread: 2, status: 'read',
      messages: [
        { from: 'dealer', text: 'Sir, please confirm dispatch time for ORD-2601.', time: '09:42 AM', receipt: 'read' },
        { from: 'us', text: 'Namaskara! ORD-2601 is Dispatch Ready. Kindly clear ₹1,50,000 overdue before gate pass.', time: '09:48 AM', receipt: 'read' },
        { from: 'dealer', text: 'Sending RTGS of ₹1,20,000 by 2 PM today. Will share UTR.', time: '10:05 AM', receipt: 'read' },
        { from: 'dealer', text: 'Also need 10 nos DOL Motor Starter next week.', time: '10:06 AM', receipt: 'unread' }
      ]
    },
    {
      id: 'WA-2', dealerId: 'D-105', unread: 1, status: 'delivered',
      messages: [
        { from: 'us', text: 'Reminder from V-CONTROL (NM): ₹2,96,000 balance is overdue by 34 days.', time: '08:30 AM', receipt: 'delivered' },
        { from: 'dealer', text: 'Received. Will confirm payment date after afternoon collection.', time: '09:15 AM', receipt: 'unread' }
      ]
    },
    {
      id: 'WA-3', dealerId: 'D-102', unread: 0, status: 'read',
      messages: [
        { from: 'dealer', text: 'Thank you, invoice matches Tally ledger.', time: 'Yesterday', receipt: 'read' },
        { from: 'us', text: 'Packed and scheduled on Mandya morning transport.', time: 'Yesterday', receipt: 'read' }
      ]
    }
  ],
  waTemplates: [
    'Namaskara {{dealer}}, your pending balance as per Tally is ₹{{due}}. Kindly share payment update.',
    'Order update from V-CONTROL (NM): Your shipment is packed and ready for transport dispatch.',
    'Thank you for your payment! We have updated your ledger in Tally Prime.'
  ],
  triageItems: [
    { id: 'TR-1', priority: 'High', title: 'Approve credit hold override — Sri Lakshmi Electricals', detail: '₹3.82L due (42 days). Promised ₹1.2L RTGS by 2 PM.', action: 'Approve / Hold' },
    { id: 'TR-2', priority: 'High', title: 'Restock 3-Phase DOL Motor Starter (0 in stock)', detail: 'Blocked 10-unit dealer request. Lead time: 3 days.', action: 'Create PO' },
    { id: 'TR-3', priority: 'Medium', title: 'Verify Tally Prime morning voucher sync', detail: '14 sales vouchers & 6 receipts queued for ledger reconciliation.', action: 'Open Tally Sync' }
  ],
  tickets: [
    { id: 'TKT-801', dealer: 'Cauvery Controls & Switchgear', issue: 'RCCB test button stuck on 2 units (Batch B-19)', status: 'Open', priority: 'High', assigned: 'Manjunath S', updated: '2026-12-27' },
    { id: 'TKT-802', dealer: 'Chamundi Power Traders', issue: 'GST invoice HSN revision requested', status: 'In Progress', priority: 'Medium', assigned: 'Kavitha Rao', updated: '2026-12-26' },
    { id: 'TKT-803', dealer: 'Sharavathi Enterprises', issue: 'Replacement DB door latch delivered', status: 'Resolved', priority: 'Low', assigned: 'Rakesh Gowda', updated: '2026-12-24' }
  ],
  employees: [
    {
      id: 'EMP-01', name: 'Rakesh Gowda', role: 'Field Sales Executive', vehicle: 'Bike (KA-09-HW-4421)',
      from: 'Mysuru', to: 'Mandya → Maddur → Mysuru', km: 118, taRate: 4.5, da: 350, stay: false, boarding: 0,
      dealersVisited: ['Cauvery Controls & Switchgear', 'Sri Lakshmi Electricals'], date: '2026-12-27', status: 'Pending Approval'
    },
    {
      id: 'EMP-02', name: 'Santosh Kulkarni', role: 'Territory Sales Officer', vehicle: 'Car (KA-01-MN-8820)',
      from: 'Bengaluru', to: 'Hassan → Chikkamagaluru', km: 245, taRate: 9.0, da: 500, stay: true, boarding: 1400,
      dealersVisited: ['Chamundi Power Traders', 'Malnad Voltages Pvt Ltd'], date: '2026-12-26', status: 'Approved'
    },
    {
      id: 'EMP-03', name: 'Pradeep Shetty', role: 'Service Engineer', vehicle: 'Bike (KA-14-ER-2190)',
      from: 'Shivamogga', to: 'Bhadravati → Tumakuru', km: 162, taRate: 4.5, da: 350, stay: true, boarding: 1100,
      dealersVisited: ['Sharavathi Enterprises', 'Deccan Wire House'], date: '2026-12-26', status: 'Pending Approval'
    }
  ],
  plannerEvents: [
    { id: 'PL-1', date: '2026-12-27', time: '08:00', type: 'Briefing', title: 'Automated Kannada Voice Briefing (Auto-clears 23:59 IST)' },
    { id: 'PL-2', date: '2026-12-27', time: '11:30', type: 'Collection', title: 'Follow up ₹1.2L RTGS — Sri Lakshmi Electricals' },
    { id: 'PL-3', date: '2026-12-28', time: '10:00', type: 'Visit', title: 'Rakesh Gowda route: Hassan → Sakleshpur' },
    { id: 'PL-4', date: '2026-12-29', time: '14:00', type: 'Restock', title: 'Receive DOL Motor Starter shipment (Main Godown)' }
  ],
  briefingKannada: {
    generatedAt: '08:00 AM IST',
    expiresAt: '11:59 PM IST',
    scriptKn: 'ನಮಸ್ಕಾರ ನಾಗರಾಜ್ ಅವರಿಗೆ. ವಿ-ಕಂಟ್ರೋಲ್ (ಎನ್.ಎಂ) ಇಂದಿನ ದೈನಂದಿನ ಸಾರಾಂಶ. ಒಟ್ಟು ಬಾಕಿ ಹಣ ಹನ್ನೊಂದು ಲಕ್ಷದ ಹದಿನಾರು ಸಾವಿರದ ಐನೂರು ರೂಪಾಯಿಗಳು. ಶ್ರೀ ಲಕ್ಷ್ಮಿ ಎಲೆಕ್ಟ್ರಿಕಲ್ಸ್ ಮತ್ತು ಮಲ್ನಾಡ್ ವೋಲ್ಟೇಜಸ್ ಅವರಿಂದ ಅತಿ ಹೆಚ್ಚು ಬಾಕಿ ಇದೆ. ಗೋದಾಮಿನಲ್ಲಿ ಡಿ.ಒ.ಎಲ್ ಮೋಟಾರ್ ಸ್ಟಾರ್ಟರ್ ಸ್ಟಾಕ್ ಶೂನ್ಯವಾಗಿದೆ, ತಕ್ಷಣ ಮರು-ಆರ್ಡರ್ ಮಾಡಿ. ಇಂದು ಮೂರು ವಾಟ್ಸಾಪ್ ಸಂದೇಶಗಳಿಗೆ ಉತ್ತರ ಬಾಕಿ ಇದೆ.',
    scriptEn: 'Namaskara Nagaraj. Today’s V-CONTROL (NM) briefing: Total dealer outstanding is ₹11,16,500. Sri Lakshmi Electricals and Malnad Voltages have the highest overdue balances (>30 days). DOL Motor Starter stock is at 0 units — please raise a restock PO. Three WhatsApp messages are waiting for reply.'
  }
};
