// All landing-page text lives here so you can edit it in one place.
// Module names, roles, plans and FAQ answers are taken from the Beas Suite app itself.

// The CRM is served from the same site as this page, so these are relative paths (no domain).
// APP_URL = the navbar "Website Link" button, the footer Login link and "Already a user? Login".
// SIGNUP_URL = every "Start for Free" / "Sign up for free" / "Try it Free" button. Same as the live page:
// they open the login page. The CRM also has a public sign-up page at '/register' - point this there if
// public sign-up is wanted later.
export const APP_URL = '/login'
export const SIGNUP_URL = '/login'
export const CONTACT_EMAIL = 'sales@asynk.in' // demo requests are emailed here

export const nav = [
  { label: 'Why Beas', href: '#why' },
  { label: 'Modules', href: '#modules' },
  { label: 'Product Tour', href: '#tour' },
  { label: 'FAQ', href: '#faq' },
]

export const heroWords = ['Leads', 'Quotations', 'Orders', 'Deliveries', 'Invoices', 'Collections', 'Staff']

export const grad = {
  green: 'from-emerald-500 to-emerald-700',
  darkGreen: 'from-green-700 to-green-900',
  orange: 'from-amber-400 to-amber-500',
  purple: 'from-violet-500 to-purple-700',
  blue: 'from-sky-600 to-blue-700',
  indigo: 'from-indigo-500 to-indigo-700',
  pink: 'from-rose-500 to-pink-600',
  teal: 'from-teal-500 to-cyan-700',
  wa: 'from-green-400 to-green-600',
}

export const industriesStrip = [
  '💧 Water Distribution', '🏬 Wholesale Distributors', '🛒 Retail Shops', '🏭 Manufacturers',
  '🚚 Delivery & Logistics', '💊 Pharma Distributors', '🧰 Service Companies', '🛞 Vehicle & Spares Dealers', '📦 FMCG Stockists',
]

export const stats = [
  { value: 8, suffix: '', label: 'connected modules' },
  { value: 50, suffix: '+', label: 'screens ready to use' },
  { value: 4, suffix: '', label: 'ready financial reports' },
  { value: 0, prefix: '₹', label: 'to start on the Free plan' },
]

// myBillBook-style numbered list (Why Beas Suite)
export const whyItems = [
  { id: 'dash', tag: 'SMART DASHBOARD', tagCls: 'bg-emerald-100 text-emerald-700', title: 'See your whole business at a glance',
    text: "Today's Sales, Profit Summary, Cashflow, Receivables vs Payables and a Business Health Score — filter by period, company, warehouse, customer or supplier.",
    mobile: { src: '/screens/mobile/menu.webp', label: 'Role-based menu' },
    points: ['Sales, profit & cashflow in one view', 'Business Health Score', 'Filter by period, warehouse or customer'] },
  { id: 'crm', tag: 'CRM', tagCls: 'bg-green-100 text-green-700', title: 'Turn every enquiry into a customer',
    text: 'Leads from WhatsApp, website form & calls land in one feed. Convert a lead to a customer, send a quotation, and turn an accepted quotation into an order in one click.',
    mobile: { src: '/screens/mobile/customers.webp', label: 'Customers' },
    points: ['WhatsApp, website & call leads in one feed', 'Lead → Customer → Quotation → Order', 'See dues and last visit for every customer'] },
  { id: 'delivery', tag: 'ORDERS & DELIVERY', tagCls: 'bg-blue-100 text-blue-700', title: 'Deliver on time, every time',
    text: 'Confirming an order reserves stock automatically. Load vehicles, deliver in parts if needed, capture Proof of Delivery (photo or signature) and record cash collected on the spot.',
    mobile: { src: '/screens/mobile/deliveries.webp', label: 'Assigned Deliveries' },
    points: ['Stock reserved when an order is confirmed', 'Photo or signature Proof of Delivery', 'Partial delivery & vehicle stock tracking'] },
  { id: 'invoice', tag: 'INVOICES & PAYMENTS', tagCls: 'bg-amber-100 text-amber-700', title: 'Get paid faster',
    text: 'Generate GST invoices from confirmed orders and send a Razorpay payment link. The invoice is marked paid automatically once the customer pays.',
    mobile: { src: '/screens/mobile/collections.webp', label: 'Collections' },
    points: ['GST invoices from confirmed orders', 'Razorpay payment links', 'Collect payments in the field'] },
  { id: 'reports', tag: 'REPORTS', tagCls: 'bg-pink-100 text-pink-700', title: 'Know your real profit',
    text: 'Profit and Loss Sheet, Balance Sheet, Cash Flow Sheet and GST Filing Sheet — always up to date. Export PDF or Excel for your CA in one click.',
    mobile: { src: '/screens/mobile/expenses.webp', label: 'Expenses' },
    points: ['P&L, Balance Sheet & Cash Flow', 'GST Filing Sheet', 'Export PDF or Excel in one click'] },
  { id: 'team', tag: 'EMPLOYEE MANAGEMENT', tagCls: 'bg-teal-100 text-teal-700', title: 'Run your team without paperwork',
    text: 'Staff, Attendance with check-in time, Leaves and Roles & Permissions. Every person only sees the data meant for them.',
    mobile: { src: '/screens/mobile/attendance.webp', label: 'My Attendance' },
    points: ['Check-in, departure & return-to-office times', 'Leave requests & approvals', 'Expense claims with receipts'] },
]

// Mobile app screens (Delivery Partner app)
export const mobileScreens = [
  { src: '/screens/mobile/dashboard.webp', icon: 'dashboard', tone: 'sky', title: 'Dashboard', text: 'Today\'s orders, deliveries and collections at a glance, with one-tap check-in.' },
  { src: '/screens/mobile/deliveries.webp', icon: 'truck', tone: 'blue', title: 'Deliveries', text: 'Filter by status, call or navigate to the customer, and mark orders delivered.' },
  { src: '/screens/mobile/customers.webp', icon: 'users', tone: 'violet', title: 'Customers', text: 'Dues, area, contact person and last visit for every customer.' },
  { src: '/screens/mobile/collections.webp', icon: 'wallet', tone: 'rose', title: 'Collections', text: 'See what is due and record payments on the spot.' },
  { src: '/screens/mobile/vehicle-stock.webp', icon: 'box', tone: 'amber', title: 'Vehicle Stock', text: 'Loaded, delivered and remaining stock for each vehicle.' },
  { src: '/screens/mobile/attendance.webp', icon: 'log', tone: 'emerald', title: 'Attendance', text: 'Check in, departure, return to office and check out.' },
  { src: '/screens/mobile/leaves.webp', icon: 'cal', tone: 'orange', title: 'Leaves', text: 'Apply for leave and follow its approval status.' },
  { src: '/screens/mobile/expenses.webp', icon: 'invoice', tone: 'teal', title: 'Expenses', text: 'Submit fuel and travel claims with receipts attached.' },
  { src: '/screens/mobile/menu.webp', icon: 'shield', tone: 'indigo', title: 'Role-based Menu', text: 'Every role sees only the screens meant for them.' },
]

// Vyapar-style "a day with Beas Suite"
export const dayTimeline = [
  { time: '08:00 AM', phase: 'MORNING LOAD', icon: 'truck', title: 'Load the vehicles',
    text: 'Delivery partners load stock onto their vehicles. Vehicle Stock is tracked apart from warehouse stock.', foot: 'Vehicle Stock' },
  { time: '11:00 AM', phase: 'BUSY HOURS', icon: 'lead', title: 'Leads & orders pour in',
    text: 'WhatsApp, website and call leads arrive. Sales Officers send quotations and confirm orders from their own login.', foot: 'Role-based access' },
  { time: '03:00 PM', phase: 'ON THE ROAD', icon: 'check', title: 'Proof of Delivery',
    text: 'Each drop is confirmed with a photo or signature. Part deliveries are fine — the rest stays on the vehicle.', foot: 'POD & partial delivery' },
  { time: '08:00 PM', phase: 'CLOSING TIME', icon: 'shield', title: 'Day-End Approvals',
    text: 'Cash collected on deliveries is checked and approved by the Admin or Accountant before the day closes.', foot: 'Cash control' },
]

export const flow = [
  { icon: 'lead', color: 'bg-green-500', title: 'Lead', text: 'From WhatsApp, website form or call' },
  { icon: 'doc', color: 'bg-violet-600', title: 'Quotation', text: 'Items, pricing & terms' },
  { icon: 'cart', color: 'bg-blue-600', title: 'Order', text: 'Stock reserved on confirm' },
  { icon: 'truck', color: 'bg-amber-500', title: 'Delivery', text: 'Vehicle load + POD' },
  { icon: 'invoice', color: 'bg-rose-600', title: 'Sales Invoice', text: 'GST invoice + payment link' },
  { icon: 'rupee', color: 'bg-emerald-700', title: 'Collection', text: 'Day-End approved' },
]

// Every sidebar group in the app
export const appModules = [
  { title: 'Dashboard', icon: 'dashboard', g: grad.indigo, items: ["Today's Sales", 'Profit Summary', 'Cashflow', 'Sales Trend', 'Expense Breakdown', 'Business Health Score'] },
  { title: 'CRM', icon: 'lead', g: grad.purple, items: ['Leads', 'Quotations', 'Customers'] },
  { title: 'ERP', icon: 'box', g: grad.green, items: ['Brands', 'Categories', 'Products', 'Suppliers', 'Inventory', 'Warehouses', 'Purchases', 'Purchase Returns'] },
  { title: 'Sales & Delivery Management', icon: 'truck', g: grad.blue, items: ['Orders', 'Sales Returns', 'Deliveries', 'Sales', 'Vehicle Stock', 'Vehicles'] },
  { title: 'Finance Management', icon: 'wallet', g: grad.teal, items: ['Receivables', 'Accounts Payable', 'Supplier Payments', 'Collections', 'Day-End Approvals', 'Expenses', 'Reports'] },
  { title: 'Reports', icon: 'trend', g: grad.pink, items: ['Profit and Loss Sheet', 'Balance Sheet', 'Cash Flow Sheet', 'GST Filing Sheet'] },
  { title: 'Invoice Management', icon: 'invoice', g: grad.orange, items: ['Sales Invoices', 'Supplier Invoices', 'Invoice Changes'] },
  { title: 'Employee Management', icon: 'users', g: grad.purple, items: ['Staff', 'Attendance', 'Leaves', 'Roles & Permissions'] },
]

// Real screenshots for the product tour
// Product tour tabs, in display order.
export const tour = [
  { id: 'dash', label: 'Dashboard', icon: 'dashboard', src: '/screens/tour/dashboard.webp', caption: 'Live KPIs, cashflow and receivables with company, warehouse, customer and supplier filters.',
    size: [1695, 948],
    spots: [
      { box: [17, 258, 337, 578], title: "Today's Sales", text: "Today's sales with received and pending amounts, plus orders, deliveries and pending orders." },
      { box: [353, 258, 563, 478], title: "This Month Sales", text: "Sales for this month, compared with last month." },
      { box: [575, 258, 784, 478], title: "Purchases", text: "Total purchases for the selected period, with a link to the purchase report." },
      { box: [796, 258, 1006, 478], title: "Expenses", text: "Business expenses for the period, with a link to the expense report." },
      { box: [1018, 258, 1228, 478], title: "Profit Summary", text: "Gross profit and net profit at a glance." },
      { box: [1240, 258, 1449, 478], title: "New Customers", text: "How many new customers you added in this period." },
      { box: [1461, 258, 1671, 478], title: "Sales Growth", text: "How your sales grew compared with last month." },
      { box: [17, 594, 337, 670], title: "Quick Actions", text: "One-tap shortcuts: New Sale, New Purchase, Collect Payment and Pending Orders." },
      { box: [17, 686, 337, 948], title: "Business Health Score", text: "One score built from sales growth, cash flow and inventory health." },
      { box: [353, 494, 1173, 804], title: "Cashflow", text: "Money coming in and going out, day by day." },
      { box: [1189, 494, 1671, 804], title: "Receivables vs Payables", text: "What customers owe you and what you owe suppliers, including overdue amounts." },
    ] },
  { id: 'customer', label: 'Customer Detail Page', icon: 'users', src: '/screens/tour/customers.webp', maxScale: 1.6, fullSize: true,
    size: [1628, 902],
    spots: [
      { box: [20, 160, 1607, 337], title: "Customer Summary", text: "Total, active and inactive customers, and the total amount outstanding." },
      { box: [687, 383, 1395, 429], title: "Search, Filter & Import", text: "Find any customer, filter or export the list, or import customers in bulk." },
      { box: [1405, 383, 1581, 429], title: "Add Customer", text: "Add a new customer." },
      { box: [722, 469, 1162, 901], title: "Sales Officer, Orders & Visits", text: "Who looks after each customer, when they last ordered and when they were last visited." },
      { box: [1166, 469, 1425, 901], title: "Outstanding & Status", text: "See which customers owe you money and who is active." },
    ],
    caption: 'Every customer with their contact person, location, sales officer, last order, last visit and outstanding balance.' },
  { id: 'order', label: 'Order Detail Page', icon: 'cart', src: '/screens/tour/orders.webp', maxScale: 1.6, fullSize: true,
    size: [1628, 878],
    spots: [
      { box: [20, 158, 1607, 320], title: "Order Summary", text: "Total, draft and confirmed orders, and the total order value." },
      { box: [713, 366, 1421, 411], title: "Search, Filter & Import", text: "Find any order, filter or export the list, or import orders in bulk." },
      { box: [1431, 366, 1581, 411], title: "New Order", text: "Create a new sales order." },
      { box: [705, 451, 975, 877], title: "Order & Payment Status", text: "See which orders are confirmed or completed, and which are paid or pending." },
      { box: [988, 451, 1420, 877], title: "Delivery", text: "How each order is delivered, its delivery status and the delivery partner." },
    ],
    caption: 'Every order with its items, total, payment status, delivery status and delivery partner.' },
  { id: 'invoices', label: 'Invoices', icon: 'invoice', src: '/screens/tour/invoices.webp', caption: 'GST-ready invoices with payment status, due dates and online payment links for customers.',
    size: [1628, 907],
    spots: [
      { box: [21, 159, 1606, 319], title: "Receivables Summary", text: "Total receivables, overdue, due soon and paid this month." },
      { box: [785, 368, 1404, 415], title: "Search & Filter", text: "Find any invoice, filter the list or change invoice settings." },
      { box: [1415, 366, 1581, 416], title: "New Invoice", text: "Create a new sales invoice." },
      { box: [901, 443, 1206, 906], title: "Total, Paid & Due", text: "What was billed, what has been paid and what is still due." },
      { box: [1209, 443, 1499, 906], title: "Payment & Invoice Status", text: "See at a glance which invoices are paid, unpaid or overdue." },
    ] },
  { id: 'reports', label: 'Reports', icon: 'chart', src: '/screens/tour/reports.webp', caption: 'Sales, purchase, expense, stock and GST reports — filter by date and export to PDF or Excel.',
    size: [1637, 903],
    spots: [
      { box: [45, 191, 365, 241], title: "Choose a Report", text: "Switch between reports from one drop-down." },
      { box: [529, 166, 1580, 266], title: "Filter & Export", text: "Pick the period, search, filter and export to PDF or Excel." },
      { box: [41, 288, 1583, 643], title: "Daily Sales Trend", text: "How your sales moved day by day." },
      { box: [20, 677, 1605, 902], title: "Transaction Details", text: "Subtotal, discount, tax, total, paid and outstanding for every invoice." },
    ] },
  { id: 'pl', label: 'Profit & Loss', icon: 'trend', src: '/screens/tour/profit-loss.webp', caption: 'Gross sales, COGS, gross profit, net profit and margins — export to PDF or Excel.',
    size: [1628, 915],
    spots: [
      { box: [44, 182, 364, 232], title: "Choose a Report", text: "Switch between reports from one drop-down." },
      { box: [817, 184, 1579, 230], title: "Filter & Export", text: "Pick the period, filter, refresh, and export to PDF or Excel." },
      { box: [1381, 302, 1593, 850], title: "Amounts", text: "Every line with its amount: Gross Sales, COGS, Gross Profit, Net Profit and margins." },
    ] },
  { id: 'att', label: 'Staff & Attendance', icon: 'cal', src: '/screens/tour/attendance.webp', caption: 'Present, on leave, week off, check-in time and late marks for every staff member.',
    size: [1621, 902],
    spots: [
      { box: [21, 160, 337, 320], title: "Total Staff", text: "How many staff members you have." },
      { box: [338, 160, 654, 320], title: "Present Today", text: "Who is present today, as a count and a percentage." },
      { box: [656, 160, 972, 320], title: "On Leave", text: "Staff on leave today." },
      { box: [973, 160, 1289, 320], title: "Week Off", text: "Staff on their weekly off." },
      { box: [1290, 160, 1606, 320], title: "Avg. Working Hours", text: "Average hours worked by your team." },
      { box: [937, 370, 1581, 415], title: "Filter & Download", text: "Search, filter and download attendance records." },
      { box: [701, 444, 1061, 876], title: "Status & Check-in", text: "Present status with exact check-in time and on-time or late marks." },
    ] },
  { id: 'roles', label: 'Roles & Permissions', icon: 'shield', src: '/screens/roles.webp', caption: 'Accountant, Delivery Partner and Sales Officer roles with module-level access and data scope.',
    size: [1598, 474],
    spots: [
      { box: [1136, 30, 1578, 75], title: "Create Roles", text: "Search roles or add a new custom role." },
      { box: [0, 175, 342, 403], title: "Roles", text: "Accountant, Delivery Partner and Sales Officer, each with its own set of modules." },
      { box: [502, 126, 942, 403], title: "Workspace & Data Scope", text: "Each role has its own workspace and sees all records or only its own." },
    ] },
  { id: 'fields', label: 'Objects & Fields', icon: 'settings', src: '/screens/tour/fields.webp', caption: 'Choose which fields appear on every form — Company, Lead, Customer, Quotation, Product, Sales Order and more.',
    size: [1607, 901],
    spots: [
      { box: [1299, 136, 1607, 188], title: "Save or Reset", text: "Save your field setup or reset it to default." },
      { box: [21, 208, 1607, 276], title: "Every Object", text: "Set up fields separately for Company, Lead, Customer, Quotation, Product, Sales Order, Supplier, Purchase and Expense." },
      { box: [21, 310, 1607, 367], title: "Safe by Design", text: "Mandatory and conditional fields always show and can't be hidden." },
      { box: [21, 388, 1607, 516], title: "Mandatory Fields", text: "Required fields like Company Name are locked and always visible." },
      { box: [41, 592, 1587, 892], title: "Optional Fields", text: "Turn fields like GST Number, PAN, CIN or Financial Year on or off with one toggle." },
    ] },
  { id: 'theme', label: 'Appearance & Branding', icon: 'palette', src: '/screens/tour/theme.webp', caption: 'Light or dark mode, background image and your own accent colour — with live preview.',
    size: [1633, 895],
    spots: [
      { box: [1018, 136, 1618, 188], title: "Save or Reset", text: "Save your changes, discard them or reset to default." },
      { box: [19, 209, 947, 368], title: "Light or Dark Mode", text: "Switch the whole app between light and dark mode." },
      { box: [19, 390, 947, 614], title: "Background", text: "Plain background, or a photo with a blurred glass effect." },
      { box: [19, 636, 947, 858], title: "Accent Colour", text: "Pick a preset or your own brand colour for buttons and links." },
      { box: [969, 209, 1617, 621], title: "Live Preview", text: "See your changes instantly before saving." },
    ] },
]
// "Smart rules built in" — from the app's Help & FAQ
export const smarts = [
  { icon: 'box', title: 'Stock reservation', text: 'Confirming an order reserves stock so it can never be double-sold.' },
  { icon: 'chart', title: 'Available stock', text: 'Always shows stock on hand minus what is already reserved.' },
  { icon: 'doc', title: 'GRN on purchases', text: 'Goods Receipt Note records what you actually received and updates warehouse stock.' },
  { icon: 'truck', title: 'Vehicle stock', text: 'Stock on a vehicle is tracked separately until it is delivered or returned.' },
  { icon: 'check', title: 'Proof of Delivery', text: 'Photo and/or signature from the customer for every delivery.' },
  { icon: 'rupee', title: 'Razorpay payment links', text: 'Send a link from any invoice; it is marked paid automatically.' },
  { icon: 'wallet', title: 'Expense claims', text: 'Staff submit claims with receipts; managers approve, reject and reimburse.' },
  { icon: 'log', title: 'Lead history kept', text: 'Converting a lead keeps its full history and links it to the customer.' },
]

export const roles = [
  { name: 'Admin', icon: 'settings', g: grad.indigo, scope: 'All data', text: 'Full control of company settings, plans, roles, approvals and every report.' },
  { name: 'Sales Officer', icon: 'lead', g: grad.purple, scope: 'Own records', text: 'Leads, quotations, customers and orders — sees only their own pipeline.' },
  { name: 'Delivery Partner', icon: 'truck', g: grad.orange, scope: 'Own records', text: 'Vehicle loads, deliveries, POD and cash collected on the route.' },
  { name: 'Accountant', icon: 'wallet', g: grad.green, scope: 'All records', text: 'Receivables, payables, collections, expenses and financial reports.' },
]

export const industries = [
  { icon: 'drop', g: 'from-sky-500 to-blue-700', title: 'Water Distribution', text: 'Daily routes, jar stock on vehicles, collections.' },
  { icon: 'box', g: 'from-emerald-500 to-teal-700', title: 'Distributors & Wholesale', text: 'Bulk orders, credit tracking, many warehouses.' },
  { icon: 'store', g: 'from-amber-400 to-orange-600', title: 'Retail & Kirana', text: 'Fast billing, GST invoices, daily cash close.' },
  { icon: 'factory', g: 'from-violet-500 to-purple-700', title: 'Manufacturing', text: 'Purchases, GRN, supplier invoices and profit.' },
  { icon: 'pill', g: 'from-rose-500 to-rose-700', title: 'Pharma & FMCG', text: 'Order taking, deliveries and outstanding control.' },
  { icon: 'truck', g: 'from-indigo-500 to-indigo-800', title: 'Logistics', text: 'Vehicles, delivery partners, POD and expenses.' },
  { icon: 'tool', g: 'from-teal-500 to-cyan-700', title: 'Service Businesses', text: 'Leads, quotations, jobs and invoices.' },
  { icon: 'building', g: 'from-pink-500 to-pink-800', title: 'Multi-branch Groups', text: 'Many companies and branches, one owner view.' },
]

export const compareRows = [
  ['GST sales invoices', 'yes', 'no', 'yes'],
  ['Leads, quotations & pipeline value', 'no', 'yes', 'yes'],
  ['WhatsApp + website form + calls in one feed', 'no', 'Add-on', 'yes'],
  ['Stock reservation, GRN & warehouses', 'Basic', 'no', 'yes'],
  ['Vehicle stock, POD & partial delivery', 'no', 'no', 'yes'],
  ['Day-End Approvals & expense claims', 'no', 'no', 'yes'],
  ['Staff, attendance, leaves & roles', 'no', 'Paid plan', 'yes'],
  ['P&L, Balance Sheet, Cash Flow, GST sheet', 'yes', 'no', 'yes'],
]

export const faqs = [
  { q: 'What is Beas Suite?', a: 'Beas Suite is a cloud business app with CRM, ERP, Sales & Delivery Management, Finance Management, Invoice Management and Employee Management. You run sales, stock, money and people from one login.' },
  { q: 'How do I convert a lead into a customer?', a: "Open the lead and use the convert action. This creates a linked customer record from the lead's details. The lead stays in your Leads list with its full history." },
  { q: 'What happens when an order is confirmed?', a: 'Confirming an order reserves the stock needed for it and moves it into the fulfilment and delivery pipeline. If stock is short or a required field like the delivery address is missing, the order will not confirm.' },
  { q: 'How does vehicle stock work?', a: 'A delivery partner loads stock onto their vehicle for a round of deliveries. That stock is tracked separately from warehouse stock until it is delivered or returned at the end of the day.' },
  { q: 'What is POD?', a: 'POD (Proof of Delivery) is the photo and/or signature captured from the customer confirming the order was delivered.' },
  { q: 'How do online invoice payments work?', a: 'If you connect Razorpay (Settings → Online Payments), you can send a customer a payment link from an invoice, and it is marked paid automatically once they pay.' },
  { q: 'Can staff see all organization data?', a: 'Not necessarily. Data visibility can be scoped by role, so a Sales Officer or Delivery Partner may only see their own leads or deliveries.' },
  { q: 'Can I use my own colours and theme?', a: 'Yes. From Appearance & Branding, Admins can turn on a custom theme with colours, dark mode and an optional background image. It applies to everyone in your organization.' },
]

export const footerCols = [
  { title: 'Product', links: [['CRM', '#modules'], ['ERP & Inventory', '#modules'], ['Sales & Delivery', '#modules'], ['Finance Management', '#modules'], ['Employee Management', '#modules']] },
  { title: 'Solutions', links: [['Distributors', '#industries'], ['Retail', '#industries'], ['Manufacturing', '#industries'], ['Logistics', '#industries']] },
  { title: 'Company', links: [['Help & FAQ', '#faq'], ['Login', APP_URL], ['Contact', `mailto:${CONTACT_EMAIL}`]] },
  { title: 'Legal', links: [['Terms & Conditions', '#'], ['Privacy Policy', '#'], ['View All Policies', '#']] },
]
