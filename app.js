/* =====================================================================
   Stanza Client Portal
   A static page talking straight to Supabase. There is no server of our
   own: the database decides what each person may read and write, so the
   worst a tampered copy of this file can do is ask questions it will not
   get answers to.
   ===================================================================== */
(function () {
  "use strict";

  const CFG = window.STANZA_CONFIG;
  const SB = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  const BUCKET = "project-files";
  const MAX_UPLOAD = 50 * 1024 * 1024; // 50 MB per file

  /* ---------------------------------------------------------------- */
  /* Small helpers                                                     */
  /* ---------------------------------------------------------------- */

  function esc(v) {
    if (v === null || v === undefined) return "";
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  function fmtDate(d) {
    if (!d) return "—";
    const t = new Date(d + (String(d).length === 10 ? "T00:00:00" : ""));
    if (isNaN(t)) return esc(d);
    return `${t.getDate()} ${MONTHS[t.getMonth()]} ${t.getFullYear()}`;
  }
  function fmtNum(n) {
    if (n === null || n === undefined || n === "") return "—";
    const x = Number(n); return isNaN(x) ? esc(n) : x.toLocaleString("en-US");
  }
  function fmtMMK(n) {
    if (n === null || n === undefined || n === "") return "—";
    const x = Number(n); return isNaN(x) ? esc(n) : x.toLocaleString("en-US") + " MMK";
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return Math.round(n / 1024) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  }
  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  function safeFileName(n) {
    let s = String(n || "file").replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 120);
    return s || "file";
  }

  const ICONS = {
    overview: '<path d="M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-16v5h6V4h-6Z"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    project: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16h.01"/>',
    timeline: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
    team: '<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.6"/><path d="M15 20a5 5 0 0 1 8.5-3.6"/>',
    materials: '<path d="M21 8 12 3 3 8l9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    boq: '<path d="M6 3h9l3 3v15H6Z"/><path d="M15 3v3h3"/><path d="M9 11h6M9 15h6M9 19h3"/>',
    designs: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="m3 15 5-5 4 4 3-3 6 6"/><circle cx="8" cy="9" r="1.4"/>',
    gallery: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
    approvals: '<path d="M9 12.5 11.2 15 16 9"/><circle cx="12" cy="12" r="9"/>',
    issues: '<path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
    variations: '<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
    documents: '<path d="M7 3h7l5 5v13H7Z"/><path d="M14 3v5h5"/><path d="M9.5 13h5M9.5 17h5"/>',
    finance: '<circle cx="12" cy="12" r="9"/><path d="M9 15s.75 1.5 3 1.5 3-1 3-2.2c0-2.8-6-1.3-6-4.1C9 8.9 10.5 8 12 8s3 .9 3 .9M12 6.5v1M12 16.5v1"/>',
    meetings: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    users: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M13.5 6.5l3 3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    warn: '<path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
    pdf: '<path d="M7 3h7l5 5v13H7Z"/><path d="M14 3v5h5"/><path d="M9.5 12h1.2a1.4 1.4 0 0 1 0 2.8H9.5V12Zm0 2.8V18"/><path d="M14 12v6h.8a1.6 1.6 0 0 0 1.6-1.6v-2.8A1.6 1.6 0 0 0 14.8 12H14Z"/>',
    download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M4.5 19.5h15"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  };
  function icon(n, s) {
    s = s || 16;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor"
      stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ""}</svg>`;
  }

  function pillTone(v) {
    const s = String(v || "").toLowerCase();
    if (/overdue|rejected|delayed|over budget|critical|open|superseded/.test(s)) return "danger";
    if (/partially|revision|attention|on hold/.test(s)) return "warn";
    if (s === "inactive") return "hold";
    if (/approved|completed|paid|resolved|closed|final|active|on track|signed|acknowledged/.test(s)) return "ok";
    if (/pending|submitted|upcoming|in progress|draft|requested|issued|not started/.test(s)) return "info";
    if (/due/.test(s)) return "warn";
    return "hold";
  }
  function pill(v) {
    if (!v) return "—";
    return `<span class="pill pill-${pillTone(v)}"><span class="pill-dot"></span>${esc(v)}</span>`;
  }
  function emptyState(t) { return `<div class="empty-state">${esc(t)}</div>`; }

  /* ---------------------------------------------------------------- */
  /* Application state                                                 */
  /* ---------------------------------------------------------------- */

  const UI = {
    booted: false,
    screen: "loading",       // loading | login | forgot | reset | app
    page: "overview",
    projectId: null,
    search: "",
    filter: "All",
    sidebarOpen: false,
    modal: null,
    pdfView: null,
    banner: null,
    busy: false,
    previewClient: false,   // staff looking at the portal as the client sees it
    dataErrors: [],
    dataLoading: false,
    memberError: false,
    authError: null,
    authNote: null,
  };

  let ME = null;             // profile row of the signed-in person
  let PROJECTS = [];         // projects this person may open
  let SETTINGS = {};         // portal_settings row
  let D = {};                // the current project's records, by table name
  const SIGNED = new Map();  // storage_path -> { url, expires }

  function walkthroughUrl(value) {
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch (_) { return ''; }
  }
  function walkthroughsHtml() {
    const rows = visible(D.walkthroughs), edit = canEdit('walkthroughs');
    return `<div class="page-head"><div><div class="eyebrow">${esc(project().name)}</div><h1 class="page-title">Walkthrough</h1><p class="page-sub">Explore the design through an interactive tour or a walkthrough video.</p></div>
      ${edit ? '<button class="btn btn-primary" data-action="new-row" data-page="walkthroughs">Add walkthrough</button>' : ''}</div>
      ${rows.length ? rows.map(r => {
        const url = walkthroughUrl(r.external_url), ready = r.status === 'Ready' && (url || (r.mode === '3D walkthrough' && r.model));
        return `<article class="card walkthrough-card"><div class="walk-meta"><span>${esc(r.mode)}</span>${pill(r.status)}</div><h2>${esc(r.title)}</h2><p class="walk-description">${esc(r.description)}</p>
          ${ready ? `<div class="walk-actions"><button class="btn btn-primary" data-action="start-walkthrough" data-id="${esc(r.id)}">${r.mode === 'Video' ? 'Play video' : 'Start walkthrough'}</button>${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open in new tab</a>` : ''}</div>` : '<p class="helper-text">The walkthrough is not available yet. Your project team will add it here when ready.</p>'}
          ${edit ? `<button class="btn btn-sm" data-action="open-row" data-page="walkthroughs" data-id="${esc(r.id)}">Edit walkthrough</button>` : ''}
          <div id="walkthrough-player-${esc(r.id)}"></div></article>`;
      }).join('') : emptyState('No walkthrough has been added for this project yet.')}
      ${edit ? '<p class="helper-text">Use the hosted player link for interactive tours, or a direct MP4 link for videos. The hosting provider controls access to external content.</p>' : ''}`;
  }

  function isStaff() { return !!ME && ME.status === "active" && ME.kind === "staff"; }
  function hasRole(list) {
    if (!isStaff()) return false;
    if (list.indexOf(ME.role) !== -1) return true;
    /* Product Owner and Managing Director stand at the same level in the
       policies, which name "managing_director" as the company-wide role.
       Reading follows that; writing does not - see isViewOnly(). */
    return ME.role === "product_owner" && list.indexOf("managing_director") !== -1;
  }

  /* The Managing Director sees everything and changes nothing. The
     database refuses the write either way; this keeps the portal from
     offering a button that would only fail. */
  function isViewOnly() {
    return !!ME && ME.kind === "staff" && ME.role === "managing_director";
  }
  const WRITE_ROLES = {
  "approvals": [
    "project_manager",
    "designer"
  ],
  "boq_items": [
    "qs"
  ],
  "design_revisions": [
    "project_manager",
    "designer"
  ],
  "documents": [
    "project_manager",
    "designer",
    "sales"
  ],
  "finance_summary": [
    "finance",
    "qs"
  ],
  "handover_records": [
    "project_manager"
  ],
  "invoices": [
    "finance",
    "qs"
  ],
  "materials": [
    "project_manager",
    "designer",
    "qs"
  ],
  "meetings": [
    "project_manager",
    "sales"
  ],
  "milestones": [
    "project_manager"
  ],
  "payment_schedule": [
    "finance",
    "qs"
  ],
  "payments": [
    "finance",
    "qs"
  ],
  "progress_snapshots": [
    "project_manager"
  ],
  "project_team": [
    "project_manager"
  ],
  "quotations": [
    "qs",
    "finance"
  ],
  "site_issues": [
    "project_manager"
  ],
  "site_media": [
    "project_manager"
  ],
  "variation_orders": [
    "project_manager",
    "qs"
  ]
};
  function canEdit(resource = UI.page, operation = "UPDATE") {
    if (!isStaff() || UI.previewClient || isPortfolio() || isViewOnly()) return false;
    if (resource === 'walkthroughs') resource = 'design_revisions';
    resource = ({overview:"progress_snapshots", finance:"finance_summary", project:"projects", access:"project_members"})[resource] || resource;
    if (resource === "projects") return hasRole(["managing_director", "project_manager", "system_admin"]);
    if (resource === "project_members") return hasRole(["managing_director", "project_manager", "sales", "system_admin"]);
    // The company-wide roles reach everything. A managing director is one
    // of them for reading, and was already turned away above.
    if (hasRole(["managing_director", "system_admin"])) return true;
    if (resource === "site_media" && operation === "INSERT" && hasRole(["subcontractor"])) return true;
    return hasRole(WRITE_ROLES[resource] || []);
  }

  /* Staff always receive internal records from the database. When a staff
     member switches to Client View we hide them here, so "what will my
     client see?" can be answered without signing in as them. This is a
     preview, not a security boundary - the real filtering happens in the
     database for actual clients. */
  function visible(rows) {
    rows = rows || [];
    return UI.previewClient ? rows.filter((r) => r.visibility !== "internal") : rows;
  }

  // Everything still sitting with the client. "Revision Requested" belongs
  // here as much as "Pending": the client has sent it back and it is not
  // settled. Counting only "Pending" hid those items from the badge and
  // from the Overview entirely, however overdue they were. One rule, used
  // everywhere that counts them, so the badge and the card cannot disagree.
  function awaitingClient(rows) {
    return visible(rows).filter((a) => /^(pending|revision)/i.test(a.response || "Pending"));
  }
  function isSentBack(a) { return /^revision/i.test(a.response || ""); }
  // Looking at every project at once rather than one of them. Reading
  // only: the figures come from several projects, so there is nothing
  // here that a Save button could sensibly write back to.
  const ALL_PROJECTS = "__all";
  function isPortfolio() { return UI.projectId === ALL_PROJECTS; }
  function canSeeAllProjects() {
    return isStaff() && !UI.previewClient
      && hasRole(["managing_director", "system_admin"]) && PROJECTS.length > 1;
  }

  function project() {
    if (isPortfolio()) return null;
    return PROJECTS.find((p) => p.id === UI.projectId) || PROJECTS[0] || null;
  }

  /* ---------------------------------------------------------------- */
  /* What each page is                                                 */
  /* ---------------------------------------------------------------- */

  const SELECT = {
    milestoneStatus: ["Not Started", "In Progress", "Pending Client Approval", "On Hold", "Completed"],
    materialStatus: ["Pending", "Submitted", "Approved", "Revision Requested", "Rejected"],
    approvalState: ["Pending", "Approved", "Revision Requested", "Rejected"],
    priority: ["Low", "Medium", "High", "Critical"],
    issueStatus: ["Open", "In Progress", "Resolved", "Closed"],
    voStatus: ["Requested", "Approved", "In Progress", "Completed", "Rejected"],
    docStatus: ["Draft", "Final", "Approved", "Signed", "Superseded", "Issued"],
    payStatus: ["Upcoming", "Due", "Paid", "Overdue", "Partially Paid"],
    invoiceKind: ["invoice", "receipt"],
    quoteStatus: ["Draft", "Issued", "Accepted", "Superseded", "Expired"],
    designStatus: ["Draft", "Pending Approval", "Revision Requested", "Approved", "Final Approved"],
    designCategory: ["Mood Board", "Floor Plan", "3D Render", "Elevation", "Detail Drawing", "Other"],
    scheduleStatus: ["On Track", "Attention Required", "Delayed", "Completed"],
    budgetStatus: ["On Track", "Attention Required", "Over Budget"],
    visibility: ["client", "internal"],
    meetingStatus: ["Pending", "Acknowledged"],
  };

  // Every record type that carries a file gets these three, appended last.
  const FILE_FIELDS = [
    { key: "__file", label: "Attached file", type: "file", full: true },
    { key: "external_url", label: "Or a link (Google Drive, Dropbox)", type: "url", full: true },
    { key: "visibility", label: "Who can see this", type: "select", options: SELECT.visibility, staffOnly: true },
  ];
  const VIS_ONLY = [{ key: "visibility", label: "Who can see this", type: "select", options: SELECT.visibility, staffOnly: true }];

  const SCHEMA = {
    milestones: {
      label: "Timeline", icon: "timeline", group: "work", table: "milestones",
      style: "table", title: "name", order: "sequence",
      // Preserve the stored sort order without exposing an Order field.
      columns: ["name", "status", "progress_pct", "planned_end"],
      fields: [
        { key: "name", label: "Stage name", full: true },
        { key: "status", label: "Status", type: "select", options: SELECT.milestoneStatus },
        { key: "progress_pct", label: "Progress (%)", type: "number" },
        { key: "planned_start", label: "Planned start", type: "date" },
        { key: "planned_end", label: "Planned finish", type: "date" },
        { key: "actual_start", label: "Actual start", type: "date" },
        { key: "actual_end", label: "Actual finish", type: "date" },
      ].concat(VIS_ONLY),
    },
    walkthroughs: {
      label: 'Walkthrough', icon: 'eye', group: 'work', table: 'walkthroughs',
      title: 'title', order: 'created_at', desc: true,
      fields: [
        {key:'title',label:'Title',full:true},
        {key:'description',label:'Description',type:'textarea',full:true},
        {key:'mode',label:'Experience',type:'select',options:['Interactive tour','Video','3D walkthrough']},
        {key:'status',label:'Status',type:'select',options:['Preparing','Ready']},
        {key:'external_url',label:'Hosted tour / direct MP4 link (HTTPS)',type:'url',full:true},
      ].concat(VIS_ONLY),
    },
    design_revisions: {
      label: "Design Files", icon: "designs", group: "work", table: "design_revisions",
      style: "gallery", title: "file_name", sub: "category", order: "uploaded_at", desc: true,
      preview: "preview_file_id",
      fields: [
        { key: "file_name", label: "Drawing name", full: true },
        { key: "category", label: "Category", type: "select", options: SELECT.designCategory },
        { key: "revision", label: "Revision" },
        { key: "status", label: "Status", type: "select", options: SELECT.designStatus },
        { key: "description", label: "Description", full: true, type: "textarea" },
        { key: "uploaded_at", label: "Upload date", type: "date" },
        { key: "__preview", label: "Preview image", type: "image", full: true },
      ].concat(FILE_FIELDS),
    },
    site_media: {
      label: "Site Photos", icon: "gallery", group: "work", table: "site_media",
      style: "gallery", title: "caption", sub: "area", order: "captured_on", desc: true,
      preview: "file_id",
      fields: [
        { key: "__preview", label: "Photo", type: "image", full: true, fileKey: "file_id" },
        { key: "caption", label: "Caption", full: true, type: "textarea" },
        { key: "captured_on", label: "Date taken", type: "date" },
        { key: "category", label: "Category" },
        { key: "phase", label: "Phase" },
        { key: "area", label: "Area" },
      ].concat(VIS_ONLY),
    },
    materials: {
      label: "Materials", icon: "materials", group: "work", table: "materials",
      style: "table", title: "name", sub: "category", order: "name",
      columns: ["name", "category", "supplier", "quantity", "status"],
      fields: [
        { key: "name", label: "Material name", full: true },
        { key: "category", label: "Category" },
        { key: "brand", label: "Brand" },
        { key: "supplier", label: "Supplier" },
        { key: "spec", label: "Specification", full: true, type: "textarea" },
        { key: "colour", label: "Colour" },
        { key: "size", label: "Size" },
        { key: "unit", label: "Unit" },
        { key: "quantity", label: "Quantity", type: "number" },
        { key: "application", label: "Where it is used", full: true },
        { key: "lead_time", label: "Lead time" },
        { key: "status", label: "Status", type: "select", options: SELECT.materialStatus },
        { key: "client_comment", label: "Client comment", full: true, type: "textarea" },
        { key: "__sample", label: "Sample photo", type: "image", full: true, fileKey: "sample_file_id" },
      ].concat(VIS_ONLY),
    },
    project_team: {
      label: "Project Team", icon: "team", group: "work", table: "project_team",
      style: "table", title: "name", order: "sequence",
      columns: ["name", "role", "phone", "email"],
      fields: [
        { key: "name", label: "Name", full: true },
        { key: "role", label: "Role" },
        { key: "phone", label: "Phone" },
        { key: "email", label: "Email", full: true },
      ].concat(VIS_ONLY),
    },
    boq_items: {
      label: "BOQ Line Items", icon: "boq", group: "work", table: "boq_items",
      style: "table", title: "description", order: "item_no",
      columns: ["item_no", "floor", "category", "description", "qty", "unit", "approval_status"],
      fields: [
        { key: "description", label: "Description", full: true, type: "textarea" },
        { key: "item_no", label: "Item no.", type: "number" },
        { key: "floor", label: "Floor / Area" },
        { key: "category", label: "Work category" },
        { key: "size", label: "Size" },
        { key: "material", label: "Material / brand", full: true },
        { key: "unit", label: "Unit" },
        { key: "qty", label: "Quantity", type: "number" },
        { key: "remark", label: "Remark", full: true },
        { key: "approval_status", label: "Approval status", type: "select", options: SELECT.approvalState },
      ].concat(VIS_ONLY),
    },
    documents: {
      label: "Documents", icon: "documents", group: "clientflow", table: "documents",
      style: "table", title: "name", sub: "folder", order: "uploaded_at", desc: true,
      columns: ["name", "folder", "version", "status", "uploaded_at"],
      fields: [
        { key: "name", label: "Document name", full: true },
        { key: "folder", label: "Folder" },
        { key: "version", label: "Version" },
        { key: "status", label: "Status", type: "select", options: SELECT.docStatus },
        { key: "uploaded_at", label: "Date", type: "date" },
      ].concat(FILE_FIELDS),
    },
    approvals: {
      label: "Approvals", icon: "approvals", group: "clientflow", table: "approvals",
      style: "table", title: "title", sub: "category", order: "submitted_at", desc: true,
      columns: ["title", "category", "submitted_at", "deadline", "response"],
      fields: [
        { key: "title", label: "What needs approving", full: true },
        { key: "category", label: "Category" },
        { key: "deadline", label: "Please respond by", type: "date" },
        { key: "response", label: "Your decision", type: "select", options: SELECT.approvalState, clientEditable: true },
        { key: "comment", label: "Your comment", full: true, type: "textarea", clientEditable: true },
      ],
    },
    site_issues: {
      label: "Site Issues", icon: "issues", group: "clientflow", table: "site_issues",
      style: "table", title: "title", sub: "area", order: "reported_at", desc: true,
      columns: ["title", "area", "priority", "status", "target_date"],
      fields: [
        { key: "title", label: "Issue", full: true },
        { key: "description", label: "Description", full: true, type: "textarea" },
        { key: "area", label: "Area" },
        { key: "priority", label: "Priority", type: "select", options: SELECT.priority },
        { key: "reported_at", label: "Reported on", type: "date" },
        { key: "reported_by", label: "Reported by" },
        { key: "responsible", label: "Responsible" },
        { key: "target_date", label: "Target fix date", type: "date" },
        { key: "status", label: "Status", type: "select", options: SELECT.issueStatus },
        { key: "corrective_action", label: "Corrective action", full: true, type: "textarea" },
      ].concat(VIS_ONLY),
    },
    variation_orders: {
      label: "Variation Orders", icon: "variations", group: "clientflow", table: "variation_orders",
      style: "table", title: "vo_no", sub: "area", order: "request_date", desc: true,
      columns: ["vo_no", "description", "cost_impact", "client_approval", "status"],
      fields: [
        { key: "vo_no", label: "VO number" },
        { key: "request_date", label: "Requested on", type: "date" },
        { key: "requested_by", label: "Requested by" },
        { key: "description", label: "What changes", full: true, type: "textarea" },
        { key: "reason", label: "Why", full: true, type: "textarea" },
        { key: "area", label: "Area" },
        { key: "cost_impact", label: "Cost impact (MMK)", type: "number" },
        { key: "time_impact", label: "Time impact" },
        { key: "client_approval", label: "Client approval", type: "select", options: SELECT.approvalState },
        { key: "status", label: "Status", type: "select", options: SELECT.voStatus },
      ].concat(FILE_FIELDS),
    },
    quotations: {
      label: "Quotations", icon: "boq", group: "clientflow", table: "quotations",
      style: "table", title: "quote_no", order: "issued_at", desc: true,
      columns: ["quote_no", "version", "issued_at", "amount", "status"],
      fields: [
        { key: "quote_no", label: "Quotation number" },
        { key: "version", label: "Version" },
        { key: "issued_at", label: "Issued on", type: "date" },
        { key: "valid_until", label: "Valid until", type: "date" },
        { key: "amount", label: "Amount (MMK)", type: "number" },
        { key: "status", label: "Status", type: "select", options: SELECT.quoteStatus },
      ].concat(FILE_FIELDS),
    },
    meetings: {
      label: "Meetings", icon: "meetings", group: "clientflow", table: "meetings",
      style: "table", title: "title", sub: "type", order: "meeting_date", desc: true,
      columns: ["title", "meeting_date", "location", "type"],
      fields: [
        { key: "title", label: "Title", full: true },
        { key: "type", label: "Type" },
        { key: "meeting_date", label: "Date", type: "date" },
        { key: "meeting_time", label: "Time", type: "time" },
        { key: "location", label: "Location", full: true },
        { key: "attendees", label: "Attendees", full: true },
        { key: "agenda", label: "Agenda", full: true, type: "textarea" },
        { key: "summary", label: "Summary", full: true, type: "textarea" },
        { key: "decisions", label: "Decisions", full: true, type: "textarea" },
      ].concat(FILE_FIELDS),
    },
    payment_schedule: {
      label: "Payment Schedule", icon: "finance", group: "finance", table: "payment_schedule",
      style: "table", title: "milestone", order: "due_date",
      columns: ["milestone", "due_date", "amount", "status"],
      fields: [
        { key: "milestone", label: "Milestone", full: true },
        { key: "due_date", label: "Due date", type: "date" },
        { key: "amount", label: "Amount (MMK)", type: "number" },
        { key: "status", label: "Status", type: "select", options: SELECT.payStatus },
      ].concat(VIS_ONLY),
    },
    invoices: {
      label: "Invoices & Receipts", icon: "finance", group: "finance", table: "invoices",
      style: "table", title: "invoice_no", order: "issue_date", desc: true,
      columns: ["invoice_no", "kind", "related_to", "amount", "status"],
      fields: [
        { key: "invoice_no", label: "Number" },
        { key: "kind", label: "Type", type: "select", options: SELECT.invoiceKind },
        { key: "related_to", label: "Related to", full: true },
        { key: "issue_date", label: "Issued on", type: "date" },
        { key: "due_date", label: "Due on", type: "date" },
        { key: "amount", label: "Amount (MMK)", type: "number" },
        { key: "status", label: "Status", type: "select", options: SELECT.payStatus },
      ].concat(FILE_FIELDS),
    },
  };

  const PROJECT_FIELDS = [
    { key: "name", label: "Project name", full: true },
    { key: "code", label: "Project code" },
    { key: "type", label: "Project type" },
    { key: "category", label: "Category" },
    { key: "address", label: "Site address", full: true, type: "textarea" },
    { key: "area_sqft", label: "Area (sq ft)", type: "number" },
    { key: "floors", label: "Floors", type: "number" },
    { key: "design_style", label: "Design style", full: true },
    { key: "description", label: "Description", full: true, type: "textarea" },
    { key: "scope", label: "Scope of work", full: true, type: "textarea" },
    { key: "contract_date", label: "Contract date", type: "date" },
    { key: "commencement_date", label: "Start date", type: "date" },
    { key: "target_completion_date", label: "Target finish", type: "date" },
    { key: "warranty_period", label: "Warranty period", full: true },
    { key: "emergency_contact", label: "Site contact" },
    { key: "working_hours", label: "Working hours" },
    { key: "site_rules", label: "Site rules", full: true, type: "textarea" },
    { key: "notes", label: "Notes", full: true, type: "textarea" },
  ];

  const NAV_GROUPS = [
    { key: "work", label: "Project" },
    { key: "clientflow", label: "Client Interaction" },
    { key: "finance", label: "Payments" },
    { key: "admin", label: "Admin" },
  ];
  const NAV_ORDER = ["walkthroughs", "milestones", "project_team", "design_revisions", "site_media", "materials", "boq_items",
                     "documents", "approvals", "site_issues", "variation_orders",
                     "quotations", "meetings", "payment_schedule", "invoices"];

  /* ---------------------------------------------------------------- */
  /* Loading data                                                      */
  /* ---------------------------------------------------------------- */

  async function loadMe() {
    const { data: { user } } = await SB.auth.getUser();
    if (!user) { ME = null; return false; }
    const { data, error } = await SB.from("profiles").select("*").eq("id", user.id).single();
    if (error || !data || data.status !== "active") {
      await SB.auth.signOut({ scope: "local" });
      ME = null; PROJECTS = []; D = {}; SIGNED.clear();
      UI.modal = null; UI.pdfView = null; UI.previewClient = false;
      UI.authError = "Your account is unavailable. Please contact your project team.";
      return false;
    }
    ME = data;
    if (!ME.email) ME.email = user.email;
    return true;
  }

  async function loadProjects() {
    const { data, error } = await SB.from("projects").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    PROJECTS = data || [];
    if (!UI.projectId || !PROJECTS.some((p) => p.id === UI.projectId)) {
      UI.projectId = PROJECTS.length ? PROJECTS[0].id : null;
    }
  }

  async function loadSettings() {
    const { data, error } = await SB.from("portal_settings").select("*").eq("id", 1).maybeSingle();
    if (error) throw error;
    SETTINGS = data || {};
  }

  const TABLES = ["walkthroughs", "milestones", "progress_snapshots", "design_revisions", "site_media",
                  "materials", "documents", "approvals", "approval_history", "site_issues", "variation_orders",
                  "quotations", "meetings", "payment_schedule", "invoices", "payments", "files",
                  "project_team", "boq_items", "finance_summary", "notifications"];

  // The all-projects view needs a little from every project rather than
  // everything from one, so it asks for its own narrow set. Row-level
  // security still decides what comes back.
  const PORTFOLIO_TABLES = ["progress_snapshots", "milestones", "finance_summary",
                            "invoices", "payment_schedule", "approvals", "site_issues"];

  let projectLoadVersion = 0;

  async function loadPortfolio() {
    const version = ++projectLoadVersion;
    D = {}; UI.dataErrors = []; UI.dataLoading = true;
    const results = await Promise.allSettled(
      PORTFOLIO_TABLES.map((t) => Promise.resolve().then(() => SB.from(t).select("*")))
    );
    if (version !== projectLoadVersion || !isPortfolio()) return;
    results.forEach((r, i) => {
      const t = PORTFOLIO_TABLES[i];
      if (r.status === "rejected" || r.value.error) {
        UI.dataErrors.push(SCHEMA[t] ? SCHEMA[t].label : t.replace(/_/g, " "));
      } else D[t] = r.value.data || [];
    });
    UI.dataLoading = false;
  }

  async function loadProjectData() {
    if (isPortfolio()) return loadPortfolio();
    const version = ++projectLoadVersion;
    const pid = UI.projectId;
    D = {}; UI.dataErrors = []; UI.dataLoading = !!pid;
    if (!pid) return;
    const results = await Promise.allSettled(TABLES.map((table) =>
      Promise.resolve().then(() => SB.from(table).select("*").eq("project_id", pid))
    ));
    // A slower request for a previous project must never replace the current one.
    if (version !== projectLoadVersion || pid !== UI.projectId) return;
    results.forEach((result, index) => {
      const table = TABLES[index];
      if (result.status === "rejected" || result.value.error) {
        UI.dataErrors.push(SCHEMA[table] ? SCHEMA[table].label : ({files:"Files", payments:"Payments", progress_snapshots:"Progress", finance_summary:"Finance Summary", notifications:"Messages"})[table] || "Project information");
      } else D[table] = result.value.data || [];
    });
    UI.dataLoading = false;
    sortAll();
    // Staff can read the profiles behind a message; a client cannot, and
    // is shown "Stanza team" instead.
    if (isStaff()) await loadNoticeAudience();
    await refreshSignedUrls();
  }

  /* ---------------------------------------------------------------- */
  /* Keeping the page current                                          */
  /* ---------------------------------------------------------------- */
  // Supabase can push changes as they happen, but that needs a WebSocket,
  // and a WebSocket cannot travel through the /api rewrite that keeps the
  // portal on a single address. It would have to reach supabase.co
  // directly - the address that is blocked here without a VPN. Measured,
  // not assumed: straight to Supabase answers "101 Switching Protocols",
  // the same request through the site's own /api answers 500.
  //
  // So the portal asks again on a timer instead, using the same ordinary
  // requests that already work on this network. A client sees a new
  // message or a new photo within a minute without touching anything.

  // One round costs about 40 KB. Checking every 45 seconds all day would
  // spend a few megabytes of someone's phone data on a page where nothing
  // is happening, so the wait doubles each time nothing has changed and
  // drops back to 45 seconds the moment something does - or the moment
  // they come back to the tab. Busy afternoon: quick. Quiet week: cheap.
  const REFRESH_EVERY = 45000;
  const REFRESH_AT_MOST = 240000;
  let refreshTimer = null;
  let refreshWait = REFRESH_EVERY;
  let refreshing = false;

  function stopAutoRefresh() {
    if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
  }

  function startAutoRefresh(wait) {
    stopAutoRefresh();
    refreshWait = wait || REFRESH_EVERY;
    refreshTimer = setTimeout(async () => {
      const changed = await quietRefresh();
      if (UI.screen !== "app") return;
      startAutoRefresh(
        changed === true  ? REFRESH_EVERY                                 // something happened: stay quick
        : changed === false ? Math.min(refreshWait * 2, REFRESH_AT_MOST)  // nothing did: ease off
        : refreshWait                                                     // did not run: same rhythm
      );
    }, refreshWait);
  }

  // Never interrupt someone. Not while a form is open, a file is being
  // read, the menu is out, or a box has the cursor in it - replacing the
  // page under any of those loses what they were doing. And nothing at all
  // while the tab is in the background: it would spend their data for a
  // screen no one is looking at.
  function nobodyIsMidTask() {
    if (UI.screen !== "app") return false;
    if (UI.busy || UI.modal || UI.pdfView || UI.sidebarOpen) return false;
    if (document.visibilityState !== "visible") return false;
    const el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return false;
    return true;
  }

  function refreshIsSafe() { return !refreshing && nobodyIsMidTask(); }

  // The database returns rows in whatever order suits it, and the copy the
  // page is holding has already been sorted for display. Comparing the two
  // as they stand says "changed" every single time - which redraws the page
  // under someone every 45 seconds and defeats the easing-off above. Line
  // them up by id first so the answer means what it says.
  function canonical(rows) {
    return JSON.stringify(
      [...rows].sort((a, b) => String(a && a.id).localeCompare(String(b && b.id)))
    );
  }

  // Same requests as loadProjectData, but it does not empty D first and
  // does not raise the loading state, so the page never blinks. Anything
  // that fails is simply left as it was until the next round.
  //
  // Answers true if something had changed, false if nothing had, and null
  // if it did not run at all - which is what decides how long to wait
  // before asking again.
  async function quietRefresh() {
    if (!refreshIsSafe()) return null;
    refreshing = true;
    try {
      const version = projectLoadVersion;
      const pid = UI.projectId;
      const portfolio = isPortfolio();
      const tables = portfolio ? PORTFOLIO_TABLES : TABLES;
      if (!portfolio && !pid) return null;

      const results = await Promise.allSettled(tables.map((table) =>
        Promise.resolve().then(() => {
          const q = SB.from(table).select("*");
          return portfolio ? q : q.eq("project_id", pid);
        })
      ));

      // A project switch or a sign-out while these were in flight wins.
      if (version !== projectLoadVersion || pid !== UI.projectId || UI.screen !== "app") return null;
      // They may have opened a form while these were in flight.
      if (!nobodyIsMidTask()) return null;

      const before = unreadCount();
      let changed = false;
      results.forEach((result, index) => {
        if (result.status === "rejected" || result.value.error) return;
        const table = tables[index];
        const rows = result.value.data || [];
        if (canonical(rows) !== canonical(D[table] || [])) changed = true;
        D[table] = rows;
      });
      if (!changed) return false;

      sortAll();
      if (isStaff()) await loadNoticeAudience();
      await refreshSignedUrls();
      if (version !== projectLoadVersion || UI.screen !== "app" || !nobodyIsMidTask()) return true;

      const gained = unreadCount() - before;
      // Redrawing scrolls back to the top otherwise, which reads as the
      // page having jumped on its own.
      const y = window.scrollY;
      if (gained > 0 && UI.page !== "notices") {
        UI.banner = { type: "saved", text: gained === 1 ? "You have a new message." : `You have ${gained} new messages.` };
      }
      render();
      window.scrollTo(0, y);
      return true;
    } catch (e) {
      // A refresh that fails is not worth telling anyone about; the page
      // still shows what it had, and the next round tries again.
      return null;
    } finally {
      refreshing = false;
    }
  }

  // Coming back to the tab is the moment someone actually wants to see
  // what changed, so do not make them wait out the timer.
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || UI.screen !== "app") return;
    await quietRefresh();
    startAutoRefresh();          // back to the quick rhythm while they are here
  });

  function projectLoadStateHtml() {
    if (UI.dataLoading) return `<div class="empty-state" role="status">Loading project information…</div>`;
    if (!(UI.dataErrors || []).length) return "";
    return `<div class="card" role="alert"><h2>Some project information couldn't be loaded</h2>
      <p>${esc(UI.dataErrors.join(", "))}. Please check your connection and try again.</p>
      <button class="btn btn-primary" data-action="retry-project">Retry</button></div>`;
  }

  function sortAll() {
    Object.keys(SCHEMA).forEach((k) => {
      const s = SCHEMA[k];
      if (!D[s.table]) return;
      D[s.table].sort((a, b) => {
        const x = a[s.order] ?? "", y = b[s.order] ?? "";
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return s.desc ? -c : c;
      });
    });
    (D.progress_snapshots || []).sort((a, b) => String(b.recorded_on).localeCompare(String(a.recorded_on)) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
  }

  function fileById(id) { return (D.files || []).find((f) => f.id === id) || null; }

  /* A signed link is only good for a fixed time, and a drawing set is not a
     thumbnail: 90 MB of CAD over a Yangon connection can take twenty
     minutes, and every retry, pause or resume the browser makes after the
     link has expired fails with nothing to explain it. So the life of the
     link is set from the size of the file, budgeted at a pessimistic
     30 KB/s, never under five minutes and never over six hours. */
  const SLOW_BYTES_PER_SEC = 30 * 1024;
  const HOUR = 3600;
  function linkLife(bytes) {
    const n = Number(bytes) || 0;
    return Math.min(6 * HOUR, Math.max(300, Math.ceil((n / SLOW_BYTES_PER_SEC) * 1.5)));
  }

  // A browser's own PDF viewer fetches the whole file before it shows
  // anything, so a very large one leaves a grey rectangle for minutes and
  // often gives up - on a phone almost always. Past this, offer the
  // download and say why instead of pretending to preview it.
  const INLINE_PDF_LIMIT = 25 * 1048576;

  const CAD_TYPES = /\.(dwg|dxf|rvt|rfa|skp|3dm|ifc|step|stp|iges|igs|max|blend)$/i;
  function fileKind(f) {
    if (!f) return "file";
    const name = f.original_name || "";
    if (/pdf$/i.test(f.mime_type || "") || /\.pdf$/i.test(name)) return "pdf";
    if (/^image\//i.test(f.mime_type || "")) return "image";
    if (CAD_TYPES.test(name)) return "cad";
    return "file";
  }
  // "FILE" tells nobody what they are about to wait for. The real extension
  // and the real size do.
  function fileTag(f) {
    if (!f) return "FILE";
    const ext = (f.original_name || "").split(".").pop();
    return (ext && ext.length <= 5 ? ext : "FILE").toUpperCase();
  }

  /* Signed URLs last an hour; ask for them in one batch, not one by one. */
  async function refreshSignedUrls() {
    const paths = (D.files || []).filter((f) => !f.deleted_at).map((f) => f.storage_path);
    if (!paths.length) return;
    try {
      const { data, error } = await SB.storage.from(BUCKET).createSignedUrls(paths, 3600);
      if (error) return;
      (data || []).forEach((row) => {
        if (row.signedUrl) SIGNED.set(row.path, { url: row.signedUrl, expires: Date.now() + 3600 * 1000 });
      });
    } catch (e) { /* a viewer with no permitted files simply gets nothing */ }
  }
  function urlFor(fileId) {
    const f = fileById(fileId);
    if (!f || f.deleted_at) return "";
    const cached = SIGNED.get(f.storage_path);
    if (!cached || cached.expires <= Date.now() + 60000 || !cached.expires) {
      SIGNED.delete(f.storage_path);
      return "";
    }
    return cached.url;
  }

  /* ---------------------------------------------------------------- */
  /* Writing                                                           */
  /* ---------------------------------------------------------------- */

  async function saveRow(table, row, id) {
    if (table === 'milestones') {
      const progress = row.progress_pct;
      if (progress === null || progress === '' || !Number.isInteger(Number(progress)) || Number(progress) < 0 || Number(progress) > 100) {
        throw new Error('Progress must be a whole number from 0 to 100.');
      }
      if (!SELECT.milestoneStatus.includes(row.status)) throw new Error('Please select a valid stage status.');
      // Send only editable fields. Preserve the stored order and server metadata.
      const clean = {};
      SCHEMA.milestones.fields.forEach(f => { if (row[f.key] !== undefined) clean[f.key] = row[f.key]; });
      clean.progress_pct = Number(progress);
      if (!id) clean.sequence = row.sequence;
      row = clean;
    }

    if (table === 'walkthroughs') {
      if (!String(row.title || '').trim()) throw new Error('Enter a walkthrough title.');
      if (row.external_url && !walkthroughUrl(row.external_url)) throw new Error('Use a valid HTTPS tour or video link.');
      if (row.status === 'Ready' && row.mode !== '3D walkthrough' && !walkthroughUrl(row.external_url)) throw new Error('Add a hosted tour or video link before marking it Ready.');
    }

    const clientAnswer = table === "approvals" && id && ME && ME.kind === "client" && ME.status === "active" && !UI.previewClient;
    if (!canEdit(table, id ? "UPDATE" : "INSERT") && !clientAnswer) throw new Error("You do not have permission to save this record.");
    if (clientAnswer) {
      if (approvalLocked((D.approvals || []).find(r => r.id === id))) throw new Error('Editing is locked. Ask your administrator to reopen it.');
      row = { response: row.response, comment: row.comment };
    }
    // Inserts keep database defaults; updates must transmit intentional clears.
    const fields = (SCHEMA[table] || {}).fields || [];
    const payload = {};
    Object.keys(row).forEach((k) => {
      if (k.startsWith("__") || row[k] === undefined) return;
      if (table === "approvals" && ["approved_once_at","client_edit_until","reopen_count"].includes(k)) return;
      const value = row[k];
      if (!id && (value === "" || value === null)) return;
      const field = fields.find((f) => f.key === k);
      if (id && value === "" && k === "uploaded_at") {
        throw new Error("Please enter the upload date.");
      }
      payload[k] = value === "" && field && ["date", "time", "number"].includes(field.type) ? null : value;
    });
    payload.project_id = UI.projectId;
    if (id) {
      const { data, error } = await SB.from(table).update(payload).eq("id", id).select("id").single();
      if (error) throw error;
      if (!data) throw new Error("The record was not saved. Please reload and check your access.");
    } else {
      const { error } = await SB.from(table).insert(payload);
      if (error) throw error;
    }
  }

  async function deleteRow(table, id) {
    if (!canEdit(table, "DELETE")) throw new Error("You do not have permission to delete this record.");
    const { error } = await SB.from(table).delete().eq("id", id);
    if (error) throw error;
  }

  /* Upload straight to storage, then record it in `files`. The storage
     policy checks the first path segment against project membership, so
     the path shape below is load-bearing, not cosmetic. */
  async function uploadFile(file, category, visibility) {
    if (file.size > MAX_UPLOAD) throw new Error("That file is " + fmtBytes(file.size) + ". The limit is " + fmtBytes(MAX_UPLOAD) + ".");
    const path = `${UI.projectId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error: upErr } = await SB.storage.from(BUCKET).upload(path, file, {
      contentType: file.type || "application/octet-stream", upsert: false,
    });
    if (upErr) throw upErr;
    const { data, error } = await SB.from("files").insert({
      project_id: UI.projectId, storage_path: path, original_name: file.name,
      mime_type: file.type || "application/octet-stream", size_bytes: file.size,
      category: category || "other", visibility: visibility || "internal",
      uploaded_by: ME.id,
    }).select().single();
    if (error) throw error;
    D.files = D.files || []; D.files.push(data);
    const { data: signed } = await SB.storage.from(BUCKET).createSignedUrl(path, 3600);
    if (signed) SIGNED.set(path, { url: signed.signedUrl, expires: Date.now() + 3600 * 1000 });
    return data;
  }

  async function downloadFile(fileId) {
    const f = fileById(fileId);
    if (!f) return;
    const big = (Number(f.size_bytes) || 0) > 8 * 1048576;
    // A large file gives no sign it has started, so say so - otherwise the
    // only feedback is nothing happening and people press it again.
    if (big) setBanner("saved", `Starting ${f.original_name} (${fmtBytes(f.size_bytes)}). Large files can take a few minutes.`);
    // Two minutes used to be the whole life of this link. A drawing set
    // that takes longer than that to arrive - or that the browser retries
    // after a dropped connection - failed with no explanation.
    const { data, error } = await SB.storage.from(BUCKET)
      .createSignedUrl(f.storage_path, linkLife(f.size_bytes), { download: f.original_name });
    if (error || !data || !data.signedUrl) {
      setBanner("error", "Couldn't prepare that download" + (error && error.message ? ": " + error.message : ". Please try again."));
      return;
    }
    const a = document.createElement("a");
    a.href = data.signedUrl; a.download = f.original_name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------------------------------------------------------------- */
  /* Auth screens                                                      */
  /* ---------------------------------------------------------------- */

  function authShell(title, sub, body) {
    return `<div class="login-screen"><div class="login-card">
      <img src="/logo.png" alt="${esc(CFG.companyName)}" class="login-logo"/>
      <div class="brand-sub" style="text-align:center;margin-bottom:18px;">Client Portal</div>
      <h1 class="login-title">${esc(title)}</h1>
      <p class="login-sub">${esc(sub)}</p>
      ${UI.authError ? `<div class="banner error">${icon("warn", 15)}<span>${esc(UI.authError)}</span></div>` : ""}
      ${UI.authNote ? `<div class="banner saved">${icon("check", 15)}<span>${esc(UI.authNote)}</span></div>` : ""}
      ${body}
      ${CFG.supportPhone ? `<p class="login-support"><a href="tel:${esc(CFG.supportPhone)}">Can't sign in? Contact support<span class="support-number">${esc(CFG.supportPhoneLabel || CFG.supportPhone)}</span></a></p>` : ""}
    </div></div>`;
  }

  function authPasswordField(id, label, autocomplete) {
    return `<div class="field"><label for="${id}">${esc(label)}</label>
      <div class="password-control"><input type="password" id="${id}" autocomplete="${autocomplete}"/>
        <button type="button" class="password-toggle" data-action="toggle-password" data-target="${id}" aria-controls="${id}" aria-label="Show ${esc(label.toLowerCase())}" aria-pressed="false">Show</button>
      </div></div>`;
  }

  function loginScreen() {
    return authShell("Sign in", "Your project's progress, drawings, documents and payments.", `
      <div class="field"><label for="f-email">Email or username</label><input type="text" id="f-email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"/></div>
      ${authPasswordField("f-password", "Password", "current-password")}
      <button class="btn btn-primary" data-action="sign-in" style="width:100%;margin-top:12px;" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Signing in…" : "Sign in"}</button>
      <button class="btn btn-ghost" data-action="go-forgot" style="width:100%;margin-top:8px;">Forgot your password?</button>`);
  }

  function forgotScreen() {
    return authShell("Reset your password", "Enter the email address on your account and we'll send a link.", `
      <div class="field"><label for="f-email">Email</label><input type="email" id="f-email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"/></div>
      <button class="btn btn-primary" data-action="send-reset" style="width:100%;margin-top:12px;" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Sending…" : "Send the link"}</button>
      <button class="btn btn-ghost" data-action="go-login" style="width:100%;margin-top:8px;">Back to sign in</button>`);
  }

  function resetScreen() {
    return authShell("Choose a new password", "At least 8 characters.", `
      ${authPasswordField("f-password", "New password", "new-password")}
      ${authPasswordField("f-password2", "Confirm new password", "new-password")}
      <button class="btn btn-primary" data-action="set-password" style="width:100%;margin-top:12px;" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Saving…" : "Save the password"}</button>`);
  }

  // A username is an alias for the account's email address. The two are
  // joined only on Supabase's own servers (the `login` function), so this
  // page cannot be used to turn a guessed username into someone's email.
  async function signInByUsername(username, password) {
    const res = await fetch(CFG.supabaseUrl + "/functions/v1/login", {
      method: "POST",
      headers: { apikey: CFG.supabaseKey, "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: username, password: password }),
    });
    const out = await res.json().catch(() => null);
    if (!res.ok || !out || !out.access_token) return { error: true };
    // Hand the tokens to the client library so the rest of the app, and the
    // silent refresh, work exactly as they do after an email sign-in.
    const { error } = await SB.auth.setSession({
      access_token: out.access_token,
      refresh_token: out.refresh_token,
    });
    return { error: error || null };
  }

  async function doSignIn() {
    const who = ((document.getElementById("f-email") || {}).value || "").trim();
    const password = (document.getElementById("f-password") || {}).value || "";
    if (!who || !password) {
      UI.authError = "Please enter your email or username, and your password.";
      return render();
    }
    UI.busy = true; UI.authError = null; render();
    try {
      const { error } = who.indexOf("@") !== -1
        ? await SB.auth.signInWithPassword({ email: who.toLowerCase(), password })
        : await signInByUsername(who.toLowerCase(), password);
      UI.busy = false;
      if (error) {
        UI.authError = "That sign-in and password don't match an account.";
        return render();
      }
      await enterApp();
    } catch (err) {
      UI.busy = false;
      UI.authError = "Sign-in failed. Please try again.";
      return render();
    }
  }

  async function doSendReset() {
    const email = (document.getElementById("f-email") || {}).value || "";
    if (!email) { UI.authError = "Please enter your email."; return render(); }
    UI.busy = true; UI.authError = null; render();
    await SB.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    UI.busy = false;
    // Always the same answer, so this page can't be used to find out which
    // email addresses have accounts.
    UI.authNote = "If that address has an account, the link is on its way.";
    UI.screen = "login";
    render();
  }

  async function doSetPassword() {
    const a = (document.getElementById("f-password") || {}).value || "";
    const b = (document.getElementById("f-password2") || {}).value || "";
    if (a.length < 8) { UI.authError = "Please use at least 8 characters."; return render(); }
    if (a !== b) { UI.authError = "The two passwords don't match."; return render(); }
    UI.busy = true; UI.authError = null; render();
    const { error } = await SB.auth.updateUser({ password: a });
    UI.busy = false;
    if (error) { UI.authError = error.message; return render(); }
    UI.authNote = "Password saved.";
    await enterApp();
  }

  async function doSignOut() {
    stopAutoRefresh();
    await SB.auth.signOut();
    ME = null; PROJECTS = []; D = {}; SIGNED.clear();
    UI.screen = "login"; UI.page = "overview"; UI.projectId = null;
    UI.authNote = "Signed out."; UI.authError = null;
    render();
  }

  /* ---------------------------------------------------------------- */
  /* Rendering                                                         */
  /* ---------------------------------------------------------------- */

  function setBanner(type, text) { UI.banner = { type, text }; render(); }

  let walkthroughCleanup = null;
  function render() {
    if (walkthroughCleanup) { walkthroughCleanup(); walkthroughCleanup = null; }
    const root = document.getElementById("app");
    if (UI.screen === "loading") { root.innerHTML = `<div class="boot-splash">Loading…</div>`; return; }
    if (UI.screen === "login")  { root.innerHTML = loginScreen(); return; }
    if (UI.screen === "forgot") { root.innerHTML = forgotScreen(); return; }
    if (UI.screen === "reset")  { root.innerHTML = resetScreen(); return; }
    root.innerHTML = appShell();
  }

  function appShell() {
    return `
      <div class="topbar-mobile">
        <button class="icon-btn" data-action="toggle-sidebar" aria-label="Menu">${icon("menu")}</button>
        <div class="topbar-title">${esc(pageLabel())}</div>
        <div style="width:34px"></div>
      </div>
      <div class="app-shell">
        ${sidebar()}
        <div class="sidebar-scrim" data-action="close-sidebar"></div>
        <main class="main">
          ${topbar()}
          <div class="main-inner">
            ${UI.banner ? `<div class="banner ${esc(UI.banner.type)}">${icon(UI.banner.type === "error" ? "warn" : "check", 15)}<span>${esc(UI.banner.text)}</span></div>` : ""}
            ${pageHtml()}
            ${footer()}
          </div>
        </main>
      </div>
      ${UI.modal ? modalHtml() : ""}
      ${UI.pdfView ? pdfViewerHtml() : ""}`;
  }

  function pageLabel() {
    if (isPortfolio() && !["info", "settings"].includes(UI.page)) return "All projects";
    if (UI.page === "overview") return "Overview";
    if (UI.page === "info") return "Contact & Legal";
    if (UI.page === "project") return "Project Info";
    if (UI.page === "finance") return "Finance Summary";
    if (UI.page === "access") return "Project Access";
    return SCHEMA[UI.page] ? SCHEMA[UI.page].label : "Overview";
  }

  function sidebar() {
    const groups = {};
    NAV_ORDER.forEach((k) => {
      const s = SCHEMA[k]; if (!s) return;
      (groups[s.group] = groups[s.group] || []).push(k);
    });
    const unread = unreadCount();
    // Every page below Overview reads one project's records, so in the
    // all-projects view the menu is just the summary and the portal
    // pages. Picking a project from the switcher brings the rest back.
    let nav = isPortfolio()
      ? `<button class="nav-item active" data-action="goto" data-page="overview">
          <span style="display:flex;align-items:center;gap:9px">${icon("overview")}All projects</span>
          <span class="nav-count">${PROJECTS.length}</span></button>`
      : `<button class="nav-item ${UI.page === "overview" ? "active" : ""}" data-action="goto" data-page="overview">
        <span style="display:flex;align-items:center;gap:9px">${icon("overview")}Overview</span></button>
      <button class="nav-item ${UI.page === "notices" ? "active" : ""}" data-action="goto" data-page="notices">
        <span style="display:flex;align-items:center;gap:9px">${icon("bell")}Messages</span>
        ${unread ? `<span class="nav-count nav-count-alert">${unread}</span>`
                 : `<span class="nav-count">${noticeBatches().length}</span>`}</button>`;

    if (!isPortfolio()) NAV_GROUPS.forEach((g) => {
      const keys = groups[g.key];
      if (g.key === "admin") {
        // Client View has to be what the client sees, whoever is looking.
        // A managing director kept these two because view-only accounts are
        // allowed to read them, and that test ran even in the preview - so
        // the MD's Client View showed Project Access and Portal Settings,
        // which no client has ever seen.
        if (UI.previewClient) return;
        // A managing director reads these pages; they just cannot act on them.
        if (!canEdit("project_members") && !isViewOnly()) return;
        nav += `<div class="nav-group-label">${esc(g.label)}</div>`;
        nav += navItem("access", "Project Access", "users", (D.__members || []).length);
        if (hasRole(["managing_director", "system_admin"])) nav += navItem("settings", "Portal Settings", "lock", null);
        return;
      }
      if (!keys || !keys.length) return;
      nav += `<div class="nav-group-label">${esc(g.label)}</div>`;
      if (g.key === "work") nav += navItem("project", "Project Info", "project", null);
      if (g.key === "finance") nav += navItem("finance", "Finance Summary", "finance", null);
      keys.forEach((k) => {
        const s = SCHEMA[k];
        nav += navItem(k, s.label, s.icon, (D[s.table] || []).length);
      });
    });
    if (isPortfolio() && hasRole(["managing_director", "system_admin"])) {
      nav += `<div class="nav-group-label">Admin</div>` + navItem("settings", "Portal Settings", "lock", null);
    }
    nav += `<div class="nav-group-label">Portal</div>` + navItem("info", "Contact & Legal", "documents", null);

    const p = project();
    const canManage = canEdit("projects");
    return `<aside class="sidebar ${UI.sidebarOpen ? "open" : ""}">
      <button class="icon-btn sidebar-close" data-action="close-sidebar" aria-label="Close menu">${icon("close", 18)}</button>
      <div class="brand">
        <div class="brand-lockup">
          <div class="brand-mark-wrap">${brandMark("brand-mark-img")}</div>
          <div class="brand-sub">Client Portal</div>
        </div>
        <hr class="brand-rule"/>
      </div>

      ${isStaff() ? `<div class="mode-switch">
        <button class="${UI.previewClient ? "" : "active"}" data-action="set-preview" data-preview="0">Admin</button>
        <button class="${UI.previewClient ? "active" : ""}" data-action="set-preview" data-preview="1">Client View</button>
      </div>` : ""}

      <div class="nav-group-label" style="padding-top:2px;">Your Project</div>
      ${PROJECTS.length > 1 || isStaff() ? `
        <select class="project-switcher" data-action="switch-project">
          ${canSeeAllProjects() ? `<option value="${ALL_PROJECTS}" ${isPortfolio() ? "selected" : ""}>All projects (${PROJECTS.length})</option>` : ""}
          ${PROJECTS.map((pr) => `<option value="${esc(pr.id)}" ${pr.id === UI.projectId ? "selected" : ""}>${esc(pr.name)}${pr.code ? " (" + esc(pr.code) + ")" : ""}</option>`).join("")}
        </select>
        ${canManage ? `<button class="btn btn-sm btn-ghost" data-action="new-project" style="width:100%;margin-top:6px;">${icon("plus", 13)} New project</button>` : ""}
      ` : p ? `
        <div class="project-card">
          <div class="project-card-avatar">${esc((p.name || "?").slice(0, 1))}</div>
          <div style="flex:1;min-width:0;">
            <div class="project-card-name">${esc(p.name)}</div>
            <div class="project-card-code">${esc(p.code || "")}</div>
          </div>
        </div>` : ""}

      <nav class="nav-list">${nav}</nav>

      <div class="assist-card">
        <div class="assist-icon">?</div>
        ${canEdit()
          ? `<div class="assist-title">You are editing</div>
             <div class="assist-body">Anything you save is visible to the client straight away, unless you mark it internal.</div>`
          : `<div class="assist-title">Need assistance?</div>
             <div class="assist-body">Your Stanza project team is here to help.</div>
             <button class="assist-link" data-action="goto" data-page="project_team">Contact project team</button>`}
      </div>

      ${SETTINGS.tagline ? `<div class="sidebar-tagline">“${esc(SETTINGS.tagline)}”</div>` : ""}

      <div style="padding:12px 14px 16px;border-top:1px solid var(--border);margin-top:8px;">
        <div style="font-size:12.5px;font-weight:600;">${esc(ME ? ME.full_name || ME.email : "")}</div>
        <div class="helper-text" style="margin-bottom:8px;">${esc(roleLabel())}</div>
        <button class="btn btn-sm btn-ghost" data-action="open-account" style="width:100%;margin-bottom:6px;">${icon("lock", 13)} Change password</button>
        <button class="btn btn-sm btn-ghost" data-action="sign-out" style="width:100%;">${icon("logout", 13)} Sign out</button>
      </div>
    </aside>`;
  }

  function navItem(page, label, ic, count) {
    return `<button class="nav-item ${UI.page === page ? "active" : ""}" data-action="goto" data-page="${esc(page)}">
      <span style="display:flex;align-items:center;gap:9px">${icon(ic)}${esc(label)}</span>
      ${count !== null && count !== undefined ? `<span class="nav-count">${count}</span>` : ""}</button>`;
  }

  function roleLabel() {
    if (!ME) return "";
    if (ME.kind === "client") return "Client";
    return ({
      product_owner: "Product Owner", managing_director: "Managing Director",
      project_manager: "Project Manager",
      designer: "Designer", qs: "QS / Cost Control", finance: "Finance",
      sales: "Sales / Customer Service", system_admin: "System Admin",
      subcontractor: "Subcontractor",
    })[ME.role] || "Stanza Team";
  }

  function topbar() {
    const p = project();
    const pending = awaitingClient(D.approvals).length;
    const name = ME ? (ME.full_name || ME.email) : "";
    const initials = (name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
    return `<div class="app-topbar">
      <div>
        <div class="topbar-greet-label">${greeting()}</div>
        <div class="topbar-greet-name">Welcome back${name ? ", " + esc(name.split(" ")[0]) : ""}</div>
      </div>
      <div class="topbar-right">
        ${isPortfolio() ? "" : `<button class="topbar-icon-btn" data-action="goto" data-page="notices"
          title="${unreadCount() ? unreadCount() + " unread message" + (unreadCount() === 1 ? "" : "s") : "Messages"}"
          aria-label="Messages">${icon("bell", 16)}${unreadCount() ? `<span class="topbar-icon-badge">${unreadCount()}</span>` : ""}</button>
        <div class="topbar-icon-btn" title="${pending} waiting on approval">${icon("warn", 16)}${pending ? `<span class="topbar-icon-badge">${pending}</span>` : ""}</div>`}
        <div class="topbar-user">
          <div class="avatar-chip">${esc(initials)}</div>
          <div>
            <div class="topbar-user-name">${esc(name)}</div>
            <div class="topbar-user-role">${esc(UI.previewClient ? "Viewing as client"
              : roleLabel() + (isViewOnly() ? " · view only" : ""))}</div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function footer() {
    const bits = [SETTINGS.phone, SETTINGS.email, SETTINGS.website].filter(Boolean);
    return `<div class="portal-footer">
      <div><strong>${esc(SETTINGS.company_name || CFG.companyName)}</strong>${bits.length ? " · " + bits.map(esc).join(" · ") : ""}</div>
      <div><a href="#" data-action="goto" data-page="info">Contact &amp; Legal</a> · Figures shown here are indicative; the signed contract governs.</div>
    </div>`;
  }

  function pageHtml() {
    if (isPortfolio()) {
      const state = projectLoadStateHtml();
      if (state && !["info", "settings"].includes(UI.page)) return state;
      if (UI.page === "info") return infoHtml();
      if (UI.page === "settings") return hasRole(["managing_director", "system_admin"]) ? settingsHtml() : portfolioHtml();
      return portfolioHtml();
    }
    if (!project()) {
      return canEdit("projects")
        ? `<div class="page-head"><div><div class="eyebrow">Stanza Team</div>
             <h1 class="page-title">No projects yet</h1>
             <p class="page-sub">Create the first one to get started.</p></div>
             <button class="btn btn-primary" data-action="new-project">${icon("plus",14)} New project</button></div>`
        : emptyState("You don't have a project yet. Your Stanza contact will add you to one.");
    }
    const loadState = projectLoadStateHtml();
    if (loadState && !["info", "settings", "access"].includes(UI.page)) return loadState;
    if (UI.page === "walkthroughs") return walkthroughsHtml();
    if (UI.page === "overview") return overviewHtml();
    if (UI.page === "notices") return noticesHtml();
    if (UI.page === "info") return infoHtml();
    if (UI.page === "project") return projectPageHtml();
    if (UI.page === "finance") return financePageHtml();
    if (UI.page === "access") {
      // A managing director may look at who has access without being
      // able to change it.
      return canEdit("project_members") || (isViewOnly() && hasRole(["managing_director"]))
        ? accessHtml() : overviewHtml();
    }
    if (UI.page === "settings") return !UI.previewClient && hasRole(["managing_director", "system_admin"]) ? settingsHtml() : overviewHtml();
    const s = SCHEMA[UI.page];
    if (!s) return overviewHtml();
    return listPageHtml(UI.page);
  }

  /* ---- overview --------------------------------------------------- */

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    return Math.ceil((new Date(String(dateStr).slice(0, 10) + "T00:00:00") - new Date()) / 86400000);
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning,";
    if (h < 18) return "Good afternoon,";
    return "Good evening,";
  }

  const BRAND_MARK_SVG = `<svg class="brand-mark-svg" viewBox="0 0 98 144" fill="currentColor" aria-hidden="true">
    <rect x="50" y="0" width="48" height="48" rx="7"/>
    <polygon points="50,48 98,48 48,96 0,96"/>
    <rect x="0" y="96" width="48" height="48" rx="7"/>
  </svg>`;
  function brandMark(cls) {
    const src = SETTINGS.logo_url || "/logo-mark.png";
    return `<img src="${esc(src)}" alt="Logo" class="${cls || "brand-mark-img"}"/>`;
  }

  /* The window of five stages around whichever one is running now. */
  function stepperHtml(phases) {
    if (!phases.length) return emptyState("No timeline yet.");
    const firstIncomplete = phases.findIndex((p) => p.status !== "Completed");
    const currentIdx = firstIncomplete === -1 ? phases.length - 1 : firstIncomplete;
    const start = Math.max(0, currentIdx - 1);
    return `<div class="stepper">${phases.slice(start, start + 5).map((p, i) => {
      const g = start + i;
      const state = p.status === "Completed" ? "done" : g === currentIdx ? "current" : "upcoming";
      const meta = state === "done" ? `Completed${p.actual_end ? " · " + fmtDate(p.actual_end) : ""}`
        : state === "current" ? `In progress · ${p.progress_pct || 0}%`
        : `${p.status === "On Hold" ? "On hold" : "Starts"}${p.planned_start ? " · " + fmtDate(p.planned_start) : ""}`;
      return `<div class="step">
        ${i > 0 ? `<div class="${state === "upcoming" ? "step-line" : "step-line-fill"}"></div>` : ""}
        <div class="step-circle ${state}">${state === "done" ? icon("check", 15) : String(g + 1)}</div>
        <div class="step-name">${esc(p.name)}</div>
        <div class="step-meta">${meta}</div>
        ${state === "current" ? `<div class="step-progress-underline"></div>` : ""}
      </div>`;
    }).join("")}</div>`;
  }

  function donut(pct, size, stroke) {
    size = size || 168; stroke = stroke || 14;
    pct = Math.max(0, Math.min(100, Number(pct) || 0));
    const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--hero-track)" stroke-width="${stroke}"/>
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--accent)" stroke-width="${stroke}"
        stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct/100)}"
        transform="rotate(-90 ${size/2} ${size/2})"/></svg>`;
  }

  function overviewHtml() {
    const p = project();
    const snap = (D.progress_snapshots || [])[0] || {};
    const admin = canEdit() && !UI.previewClient;
    const addr = (p.address || "").split(",").map((s) => s.trim()).filter(Boolean);
    const location = addr.length >= 2 ? addr[addr.length - 2] : (p.address || "—");

    const phases = visible(D.milestones).slice().sort((a,b) => (a.sequence || 0) - (b.sequence || 0));
    const currentPhase = phases.find(m => ['In Progress','Pending Client Approval','On Hold'].includes(m.status)) || phases.find(m => m.status !== 'Completed');
    const approved = visible(D.approvals).filter(a => a.response === 'Approved');
    const canRespond = ME && ME.kind === 'client' && ME.status === 'active' && !UI.previewClient;
    const done = phases.filter((m) => m.status === "Completed").length;
    const pending = awaitingClient(D.approvals).slice().sort((a,b) => String(a.deadline || "9999").localeCompare(String(b.deadline || "9999")));
    const nextDeadline = pending.slice().sort((a, b) =>
      String(a.deadline || "").localeCompare(String(b.deadline || "")))[0];
    const nextPay = visible(D.payment_schedule)
      .filter((x) => x.status === "Due" || x.status === "Upcoming")
      .sort((a, b) => String(a.due_date || "").localeCompare(String(b.due_date || "")))[0];
    const daysLeft = daysUntil(p.target_completion_date);
    const photos = visible(D.site_media).slice(0, 4);
    const docs = visible(D.documents).slice().sort((a,b) => String(b.uploaded_at || "").localeCompare(String(a.uploaded_at || ""))).slice(0, 4);
    const updates = visible(D.site_media).slice().sort((a,b) => String(b.captured_on || "").localeCompare(String(a.captured_on || ""))).slice(0, 4);
    const hasProgress = snap.overall_pct != null && Number.isFinite(Number(snap.overall_pct));
    const pct = Math.max(0, Math.min(100, Math.round(Number(snap.overall_pct) || 0)));

    return `
      <div class="hero-card dashboard-hero">
        <div class="hero-ring-deco" aria-hidden="true"></div>
        <button class="glass-motion-toggle" data-action="toggle-glass-motion" aria-pressed="false" aria-label="Pause decorative motion">Pause motion</button>
        <div>
          <div class="hero-live"><span class="hero-live-dot"></span>Live Project</div>
          <div class="hero-title">${esc(p.name)}</div>
          <div class="hero-sub">${esc(p.type || "")}${p.category ? " · " + esc(p.category) : ""}</div>
          <div class="hero-stats">
            <div><div class="hero-stat-label">Location</div><div class="hero-stat-value">${esc(location || "—")}</div></div>
            <div><div class="hero-stat-label">Project ID</div><div class="hero-stat-value">${esc(p.code || "—")}</div></div>
            <div><div class="hero-stat-label">Target handover</div><div class="hero-stat-value">${fmtDate(p.target_completion_date)}</div></div>
          </div>
          <div class="hero-project-facts">
            <div><span>Current phase</span><strong>${esc(currentPhase ? currentPhase.name : phases.length ? 'All phases completed' : 'Not scheduled')}</strong><small>${esc(currentPhase ? currentPhase.status : '')}</small></div>
            <div><span>${daysLeft !== null && daysLeft < 0 ? 'Days overdue' : 'Days left'}</span><strong class="hero-days">${daysLeft === null || !Number.isFinite(daysLeft) ? '—' : Math.abs(daysLeft)}</strong><small>${daysLeft === 0 ? 'Handover due today' : 'Until target handover'}</small></div>
          </div>
          ${canEdit('progress_snapshots','INSERT') ? '<button class="btn btn-primary" style="margin-top:18px;" data-action="record-progress">Edit overall progress</button>' : ''}
        </div>
        <div class="hero-donut-wrap">
          ${donut(pct, 232, 20)}
          <div style="position:absolute;display:flex;flex-direction:column;align-items:center;">
            <div class="hero-donut-num">${hasProgress ? pct + "%" : "—"}</div>
            <div class="hero-donut-label">${hasProgress ? "Overall<br/>progress" : "Awaiting update"}</div>
          </div>
        </div>
      </div>

      ${/* Each tile summarises a page, so each one opens it. They are real
            buttons rather than divs with a click on them, so the keyboard
            and a screen reader treat them as the links they are, and the
            chevron says they can be tapped without waiting for a hover
            that a phone never gives. */""}
      <div class="grid kpi-grid">
        <button type="button" class="card kpi-card" data-action="goto" data-page="milestones"
                aria-label="Schedule — open the timeline">
          <div class="kpi-chip kpi-chip-peach">${icon("timeline", 17)}</div>
          <div class="kpi-card-body"><div class="kpi-card-label">Schedule</div>
            <div class="kpi-card-value">${esc(snap.schedule_status || "—")}</div>
            <div class="kpi-card-note">${daysLeft !== null ? (daysLeft >= 0 ? daysLeft + " days remaining" : Math.abs(daysLeft) + " days overdue") : "—"}</div></div>
          <span class="kpi-go" aria-hidden="true">›</span>
        </button>
        <button type="button" class="card kpi-card" data-action="goto" data-page="milestones"
                aria-label="Phases completed — open the timeline">
          <div class="kpi-chip kpi-chip-mint">${icon("check", 17)}</div>
          <div class="kpi-card-body"><div class="kpi-card-label">Phases completed</div>
            <div class="kpi-card-value">${done} of ${phases.length}</div>
            <div class="kpi-card-note">${esc(p.next_milestone || "")}</div></div>
          <span class="kpi-go" aria-hidden="true">›</span>
        </button>
        <button type="button" class="card kpi-card" data-action="goto" data-page="approvals"
                aria-label="${admin ? "Client action" : "Your action"} — open approvals">
          <div class="kpi-chip kpi-chip-blush">${icon("warn", 17)}</div>
          <div class="kpi-card-body"><div class="kpi-card-label">${admin ? "Client action" : "Your action"}</div>
            <div class="kpi-card-value">${pending.length} approval${pending.length === 1 ? "" : "s"}</div>
            <div class="kpi-card-note">${nextDeadline && nextDeadline.deadline ? "Next due " + fmtDate(nextDeadline.deadline) : "Nothing pending"}</div></div>
          <span class="kpi-go" aria-hidden="true">›</span>
        </button>
        <button type="button" class="card kpi-card" data-action="goto" data-page="payment_schedule"
                aria-label="Payment — open the payment schedule">
          <div class="kpi-chip kpi-chip-neutral">${icon("finance", 17)}</div>
          <div class="kpi-card-body"><div class="kpi-card-label">Payment</div>
            <div class="kpi-card-value">${nextPay ? "Next: " + fmtDate(nextPay.due_date) : "Up to date"}</div>
            <div class="kpi-card-note">${nextPay ? esc(nextPay.milestone) : "No payments due"}</div></div>
          <span class="kpi-go" aria-hidden="true">›</span>
        </button>
      </div>

      ${/* The timeline sat in a narrow column beside a much taller card,
             which left a large empty patch down the middle of the page and
             cut the last stage off at the column edge. It runs the full
             width now, and Action Required pairs with a card its own size. */""}
      <div class="card journey-card">
        <div class="flex-between" style="margin-bottom:16px;">
          <div><div class="eyebrow" style="margin-bottom:4px;">Project Journey</div>
            <h2 style="font-size:19px;">Current timeline</h2></div>
          <button class="btn btn-sm btn-ghost" data-action="goto" data-page="milestones">View full timeline →</button>
        </div>
        ${stepperHtml(phases)}
      </div>

      <div class="dashboard-reports">
        <section class="card report-card approval-overview">
          <div class="flex-between"><div class="eyebrow">Action Required</div><button class="report-link" data-action="goto" data-page="approvals">View all →</button></div>
          <h2>Waiting on client</h2>
          <div class="approval-counts"><span>${pending.length} awaiting decision</span><span class="pill pill-ok">${approved.length} approved</span></div>
          ${canRespond ? '<p class="helper-text">Review the details, choose your decision and submit it.</p>' : ''}
          <div class="action-list">
            ${pending.length ? pending.slice(0,4).map(a => {
              const left = daysUntil(a.deadline);
              const overdue = Number.isFinite(left) && left < 0;
              return `<div class="approval-overview-item"><div class="action-body"><div class="action-title">${esc(a.title)}</div><div class="action-meta">${esc(a.category || 'Approval request')}${
                  /* Marked only when it was sent back, so an item merely
                     waiting to be looked at still reads exactly as before. */
                  isSentBack(a) ? ` <span class="pill pill-warn sent-back"><span class="pill-dot"></span>Revision requested</span>` : ""}</div>
                <div class="approval-deadline ${overdue ? 'is-overdue' : ''}">Deadline: ${a.deadline ? fmtDate(a.deadline) : 'Not set'}${Number.isFinite(left) ? ' · ' + (overdue ? Math.abs(left) + ' days overdue' : left === 0 ? 'Due today' : left + ' days left') : ''}</div></div>
                <button class="btn btn-primary btn-sm" data-action="open-row" data-page="approvals" data-id="${esc(a.id)}">${canRespond ? 'Review & approve' : 'Review'}</button></div>`;
            }).join('') : emptyState('No requests waiting on the client.')}
          </div>
          ${approved.length ? `<div class="approval-approved"><h3>Approved</h3>${approved.slice(0,2).map(a => `<button class="approval-approved-row" data-action="open-row" data-page="approvals" data-id="${esc(a.id)}"><span>${esc(a.title)}</span><span>${icon('check',14)} Approved</span></button>`).join('')}</div>` : ''}
        </section>
        <section class="card report-card" aria-labelledby="recent-documents-heading">
          <div class="report-heading"><div><div class="eyebrow">Document Center</div><h2 id="recent-documents-heading">Recent documents</h2></div>
            <button class="report-link" data-action="goto" data-page="documents">View all →</button></div>
          ${docs.length ? `<div class="report-documents">${docs.map(d => {
            const f = d.file_id && fileById(d.file_id);
            const fileLabel = f ? (/\.pdf$/i.test(f.original_name || '') ? 'PDF' : 'FILE') : 'DOC';
            return `<div class="report-document"><span class="report-file-icon" aria-hidden="true">${fileLabel}</span>
              <button class="report-document-info" data-action="open-row" data-page="documents" data-id="${esc(d.id)}"><strong>${esc(d.name)}</strong><span>${esc([d.folder, d.version, d.uploaded_at ? fmtDate(d.uploaded_at) : ''].filter(Boolean).join(' · '))}</span></button>
              ${d.status ? pill(d.status) : ''}
              ${f ? `<button class="report-download" data-action="download-file" data-file="${esc(d.file_id)}" aria-label="${esc('Download ' + d.name)}">${icon('download',22)}</button>` : ''}
            </div>`;
          }).join('')}</div>` : emptyState('Project documents will appear here when your team adds them.')}
        </section>
      </div>

      <div class="dashboard-reports">
        <section class="card report-card" aria-labelledby="latest-updates-heading">
          <div class="report-heading"><div><div class="eyebrow">Live Report</div><h2 id="latest-updates-heading">Latest updates</h2></div>
            <button class="report-link" data-action="goto" data-page="site_media">All updates →</button></div>
          ${updates.length ? `<ol class="report-timeline">${updates.map(m => `<li class="report-update">
            <span class="report-date">${fmtDate(m.captured_on)}</span><span class="report-track" aria-hidden="true"></span>
            <div class="report-update-body"><span class="report-tag">${esc(m.category || 'Site update')}</span>
              <button class="report-update-title" data-action="open-row" data-page="site_media" data-id="${esc(m.id)}">${esc(m.caption || 'Site progress update')}</button>
              ${(m.area || m.phase) ? `<p>${esc([m.area,m.phase].filter(Boolean).join(' · '))}</p>` : ''}</div>
          </li>`).join('')}</ol>` : emptyState("Your team's latest site updates will appear here.")}
        </section>
        ${photos.length ? `<section class="card report-card dashboard-site-preview"><div class="report-heading"><div><div class="eyebrow">On Site</div><h2>Latest site photos</h2></div><button class="report-link" data-action="goto" data-page="site_media">View gallery →</button></div><div class="gallery-grid">${photos.map(m => tile('site_media',m)).join('')}</div></section>` : ''}
      </div>`;
  }

  /* ---- generic list pages ----------------------------------------- */

  function searchText(row) {
    let out = "";
    Object.keys(row).forEach((k) => {
      const v = row[k];
      if (typeof v === "string" && !/^data:/.test(v)) out += " " + v;
      else if (typeof v === "number") out += " " + v;
    });
    return out.toLowerCase();
  }

  function listPageHtml(key) {
    const s = SCHEMA[key];
    const all = visible(D[s.table]);
    let rows = all;
    const fdef = s.fields.find((f) => f.type === "select" && !f.staffOnly);
    if (fdef && UI.filter !== "All") rows = rows.filter((r) => r[fdef.key] === UI.filter);
    if (UI.search) { const q = UI.search.toLowerCase(); rows = rows.filter((r) => searchText(r).includes(q)); }

    const chips = fdef ? `<div class="chip-row">
      <button class="chip ${UI.filter === "All" ? "active" : ""}" data-action="set-filter" data-filter="All">All (${all.length})</button>
      ${fdef.options.filter((o) => all.some((r) => r[fdef.key] === o))
        .map((o) => `<button class="chip ${UI.filter === o ? "active" : ""}" data-action="set-filter" data-filter="${esc(o)}">${esc(o)} (${all.filter((r) => r[fdef.key] === o).length})</button>`).join("")}
    </div>` : "";

    let body;
    if (!rows.length) body = emptyState(all.length ? "Nothing matches that search." : "Nothing here yet." + (canEdit() ? " Use Add to create the first one." : ""));
    else if (s.style === "gallery") body = `<div class="gallery-grid">${rows.map((r) => tile(key, r)).join("")}</div>`;
    else body = tableHtml(key, rows);

    return `
      <div class="page-head"><div>
        <div class="eyebrow">${isStaff() ? "Stanza Team" : "Client Portal"}</div>
        <h1 class="page-title">${esc(s.label)}</h1>
        <p class="page-sub">${all.length} record${all.length === 1 ? "" : "s"}</p>
      </div>${canEdit(key, "INSERT") ? `<button class="btn btn-primary" data-action="new-row" data-page="${esc(key)}">${icon("plus",14)} Add</button>` : ""}</div>
      <div class="toolbar"><input class="search-input" type="text" placeholder="Search ${esc(s.label.toLowerCase())}…" value="${esc(UI.search)}"/></div>
      ${chips}<div style="height:14px"></div>${body}`;
  }

  function attachmentChip(key, row) {
    const s = SCHEMA[key];
    const fid = row.file_id;
    if (fid && fileById(fid)) {
      const f = fileById(fid);
      const kind = fileKind(f);
      // A drawing file cannot be previewed in any browser, so it says what
      // it is and how big, and goes straight to the download.
      const label = kind === "pdf" ? "PDF" : fileTag(f);
      const size = f.size_bytes ? " " + fmtBytes(f.size_bytes) : "";
      return `<span class="pdf-chip${kind === "cad" ? " cad-chip" : ""}" data-action="${kind === "pdf" ? "view-file" : "download-file"}" data-file="${esc(fid)}" data-stop="1" title="${esc(f.original_name + (f.size_bytes ? " · " + fmtBytes(f.size_bytes) : ""))}">${icon("pdf",11)} ${esc(label)}${esc(size)}</span>`;
    }
    if (row.external_url) return `<a class="pdf-chip" href="${esc(row.external_url)}" target="_blank" rel="noopener" data-stop="1">↗ LINK</a>`;
    return "";
  }
  function internalChip(row) {
    if (!isStaff() || row.visibility !== "internal") return "";
    return `<span class="pdf-chip" style="background:var(--hold-soft);color:var(--hold);cursor:default;" title="Hidden from the client">Internal</span>`;
  }

  function cellValue(key, col, row) {
    const s = SCHEMA[key];
    const f = s.fields.find((x) => x.key === col);
    const v = row[col];
    if (f && f.type === "date") return fmtDate(v);
    if (col === "amount" || col === "cost_impact") return fmtMMK(v);
    if (f && f.type === "number") return fmtNum(v);
    if (/status|response|approval|priority/.test(col)) return pill(v);
    return esc(v === null || v === undefined || v === "" ? "—" : v);
  }

  function tableHtml(key, rows) {
    const s = SCHEMA[key];
    const admin = canEdit(key);
    // Long-text columns get a wider minimum so a phone scrolls the table
    // sideways instead of stacking a sentence one word per line.
    const cls = (c) => {
      const f = s.fields.find((x) => x.key === c);
      const parts = [];
      if (/amount|qty|quantity|cost|progress|sequence/.test(c)) parts.push("num");
      if ((f && f.type === "textarea") || c === s.title) parts.push("wide");
      // A phone number broken across two lines is not a phone number any
      // more - you cannot read it back or dial it. It stays on one line and
      // the table scrolls sideways, which it already does.
      if (/^(phone|mobile|tel)$/.test(c)) parts.push("nowrap");
      return parts.length ? ` class="${parts.join(" ")}"` : "";
    };
    // On a phone the first column is all you see before swiping, so lead with
    // the one that names the record rather than with its serial number.
    const cols = (window.innerWidth <= 860 && s.columns.indexOf(s.title) > 0)
      ? [s.title].concat(s.columns.filter((c) => c !== s.title))
      : s.columns;
    return `<div class="table-wrap"><table><thead><tr>
      ${cols.map((c) => {
        const f = s.fields.find((x) => x.key === c);
        return `<th${cls(c)}>${esc(f ? f.label : c)}</th>`;
      }).join("")}<th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr data-action="open-row" data-page="${esc(key)}" data-id="${esc(r.id)}" style="cursor:pointer">
        ${cols.map((c) => {
          const wide = / wide|"wide/.test(cls(c));
          const body = c === s.title
            ? `<strong>${cellValue(key, c, r)}</strong>${attachmentChip(key, r)}${internalChip(r)}`
            : cellValue(key, c, r);
          // A paragraph in a cell made rows twelve lines tall on a phone.
          // Three lines here; the row opens for the whole of it.
          return `<td${cls(c)}>${wide ? `<span class="clamp3">${body}</span>` : body}</td>`;
        }).join("")}
        <td><div class="row-actions">
          ${admin ? `<button class="btn btn-sm btn-ghost" data-action="open-row" data-page="${esc(key)}" data-id="${esc(r.id)}" data-stop="1" aria-label="Edit">${icon("edit",14)}</button>` : ""}
        </div></td></tr>`).join("")}
    </tbody></table></div>`;
  }

  function tile(key, row) {
    const s = SCHEMA[key];
    const previewId = row[s.preview] || row.file_id;
    const url = previewId ? urlFor(previewId) : "";
    const f = row.file_id ? fileById(row.file_id) : null;
    const isPdf = f && (/pdf$/i.test(f.mime_type) || /\.pdf$/i.test(f.original_name));
    const isImage = f && /^image\//i.test(f.mime_type || "");
    return `<div class="gallery-tile" data-action="open-row" data-page="${esc(key)}" data-id="${esc(row.id)}" style="cursor:pointer">
      ${url ? `<img src="${esc(url)}" alt="${esc(row[s.title] || "")}" loading="lazy"/>`
            : `<div class="image-preview empty" style="width:100%;height:100%;border-radius:0;border:none;">${icon("image",22)}</div>`}
      ${row.category ? `<span class="cat-tag">${esc(row.category)}</span>` : ""}
      ${isPdf ? `<span class="pdf-badge" data-action="view-file" data-file="${esc(row.file_id)}" data-stop="1">PDF</span>`
        : (f && !isImage) ? `<span class="pdf-badge" data-action="download-file" data-file="${esc(row.file_id)}" data-stop="1" title="${esc(f.original_name)}">${esc(fileTag(f))}${f.size_bytes ? " " + esc(fmtBytes(f.size_bytes)) : ""}</span>`
        : (!f && row.external_url) ? `<a class="pdf-badge" href="${esc(row.external_url)}" target="_blank" rel="noopener" data-stop="1">LINK ↗</a>` : ""}
      ${isStaff() && row.visibility === "internal" ? `<span class="pdf-badge" style="background:rgba(80,76,70,.92);left:auto;right:8px;bottom:34px;">INTERNAL</span>` : ""}
      <span class="cap">${esc(String(row[s.title] || "").slice(0, 60))}</span>
    </div>`;
  }

  /* ---- contact & legal, settings, access -------------------------- */

  function block(title, body) {
    if (!String(body || "").trim()) return "";
    return `<div class="card" style="margin-bottom:14px;">
      <div class="section-title" style="margin:0 0 8px;">${esc(title)}</div>
      <div class="legal-prose">${esc(body)}</div></div>`;
  }

  function infoHtml() {
    const rows = [["Phone", SETTINGS.phone], ["Email", SETTINGS.email], ["Website", SETTINGS.website],
                  ["Office hours", SETTINGS.office_hours], ["Address", SETTINGS.address]].filter((r) => String(r[1] || "").trim());
    return `
      <div class="page-head"><div><div class="eyebrow">Portal</div>
        <h1 class="page-title">Contact &amp; Legal</h1>
        <p class="page-sub">How to reach us, and how your information is handled.</p></div></div>
      <div class="card" style="margin-bottom:14px;">
        <div class="section-title" style="margin:0 0 10px;">${esc(SETTINGS.company_name || CFG.companyName)}</div>
        ${rows.length ? `<div class="info-grid">${rows.map((r) => `<div><div class="info-label">${esc(r[0])}</div><div class="info-value">${esc(r[1])}</div></div>`).join("")}</div>`
                      : emptyState("Contact details haven't been filled in yet.")}
        ${SETTINGS.support_note ? `<div class="legal-prose" style="margin-top:14px;">${esc(SETTINGS.support_note)}</div>` : ""}
      </div>
      ${block("Privacy Notice", SETTINGS.privacy_notice)}
      ${block("Terms of Use", SETTINGS.terms_of_use)}
      ${block("Client Data Consent", SETTINGS.data_consent)}
      ${block("Data Retention & Access", SETTINGS.data_retention)}`;
  }

  const FINANCE_FIELDS = [
    { key: "original_contract_value", label: "Original contract value (MMK)", type: "number" },
    { key: "approved_additional_works", label: "Approved additional works (MMK)", type: "number" },
    { key: "revised_contract_value", label: "Revised contract value (MMK)", type: "number" },
    { key: "total_invoiced", label: "Total invoiced (MMK)", type: "number" },
    { key: "total_paid", label: "Total paid (MMK)", type: "number" },
    { key: "outstanding_balance", label: "Outstanding balance (MMK)", type: "number" },
    { key: "payment_progress", label: "Payment progress (%)", type: "number" },
    { key: "note", label: "Note", full: true, type: "textarea" },
  ];

  function financeSummary() { return visible(D.finance_summary)[0] || {}; }

  function financePageHtml() {
    const fs = financeSummary();
    const admin = canEdit("finance_summary");
    const money = [
      ["Contract value", fs.revised_contract_value || fs.original_contract_value],
      ["Invoiced", fs.total_invoiced], ["Paid", fs.total_paid],
      ["Outstanding", fs.outstanding_balance],
    ];
    return `<div class="page-head"><div><div class="eyebrow">${isStaff() ? "Stanza Team" : "Client Portal"}</div>
        <h1 class="page-title">Finance Summary</h1>
        <p class="page-sub">Contract value against what has been invoiced and paid.</p></div>
        ${/* Neither `m` nor `s` exists in this function - the label test that
              was here threw "m is not defined" and stopped the whole Finance
              Summary page from rendering for anyone able to edit it. This is
              the finance form's own save button; the approvals wording
              belongs on the approvals modal, not here. */""}
        ${admin ? `<button class="btn btn-primary" data-action="save-finance" ${UI.busy ? "disabled" : ""}>${icon("check",14)} ${UI.busy ? "Saving…" : "Save"}</button>` : ""}</div>
      ${admin ? `<div class="card" id="finance-form">${renderFields(FINANCE_FIELDS, fs, false)}</div>`
        : `<div class="card"><div class="info-grid">
             ${money.filter((m) => m[1] !== null && m[1] !== undefined).map((m) => `
               <div><div class="info-label">${esc(m[0])}</div><div class="info-value">${fmtMMK(m[1])}</div></div>`).join("")}
             ${fs.payment_progress !== null && fs.payment_progress !== undefined ? `
               <div><div class="info-label">Payment progress</div><div class="info-value">${fmtNum(fs.payment_progress)}%</div></div>` : ""}
           </div>${fs.note ? `<div class="legal-prose" style="margin-top:14px;">${esc(fs.note)}</div>` : ""}</div>`}`;
  }

  function projectPageHtml() {
    const p = project();
    const admin = canEdit("projects");
    return `<div class="page-head"><div><div class="eyebrow">${isStaff() ? "Stanza Team" : "Client Portal"}</div>
        <h1 class="page-title">Project Info</h1>
        <p class="page-sub">${esc(p.code || "")}</p></div>
        ${admin ? `<button class="btn btn-primary" data-action="save-project" ${UI.busy ? "disabled" : ""}>${icon("check",14)} ${UI.busy ? "Saving…" : "Save"}</button>` : ""}</div>
      <div class="card" id="project-form">${renderFields(PROJECT_FIELDS, p, !admin)}</div>`;
  }

  const SETTINGS_FIELDS = [
    { key: "company_name", label: "Company name", full: true },
    { key: "phone", label: "Phone" }, { key: "email", label: "Email" },
    { key: "website", label: "Website" }, { key: "office_hours", label: "Office hours" },
    { key: "address", label: "Office address", full: true, type: "textarea" },
    { key: "support_note", label: "How to reach us about a project", full: true, type: "textarea" },
    { key: "privacy_notice", label: "Privacy Notice", full: true, type: "textarea" },
    { key: "terms_of_use", label: "Terms of Use", full: true, type: "textarea" },
    { key: "data_consent", label: "Client Data Consent", full: true, type: "textarea" },
    { key: "data_retention", label: "Data Retention & Access", full: true, type: "textarea" },
  ];

  function settingsHtml() {
    const readOnly = isViewOnly();
    return `<div class="page-head"><div><div class="eyebrow">Admin</div>
        <h1 class="page-title">Portal Settings</h1>
        <p class="page-sub">Shown to every client on every project.</p></div>
        ${readOnly ? "" : `<button class="btn btn-primary" data-action="save-settings" ${UI.busy ? "disabled" : ""}>${icon("check",14)} ${UI.busy ? "Saving…" : "Save"}</button>`}</div>
      <div class="card" id="settings-form">${renderFields(SETTINGS_FIELDS, SETTINGS, readOnly)}</div>`;
  }

  function accessHtml() {
    if (UI.memberError) return `<div class="card" role="alert"><p>Project access information couldn't be loaded.</p><button class="btn btn-primary" data-action="retry-members">Retry</button></div>`;
    const members = D.__members || [];
    return `<div class="page-head"><div><div class="eyebrow">Admin</div>
        <h1 class="page-title">Project Access</h1>
        <p class="page-sub">Who can open <strong>${esc(project().name)}</strong>. Removing someone here removes their access immediately.</p></div>
        ${canEdit("project_members") ? `<button class="btn btn-primary" data-action="add-member">${icon("plus",14)} Give someone access</button>` : ""}</div>
      ${members.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Username</th><th>Type</th><th>Since</th><th></th></tr></thead><tbody>
        ${members.map((m) => `<tr>
          <td><strong>${esc(m.full_name || "—")}</strong></td>
          <td>${esc(m.email || "—")}</td>
          <td>${esc(m.username || "—")}</td>
          <td>${esc(m.kind === "staff" ? (m.role || "staff").replace(/_/g, " ") : "client")}</td>
          <td>${fmtDate(m.granted_at)}</td>
          <td><div class="row-actions">${canEdit("project_members") ? `<button class="btn btn-sm btn-ghost btn-danger" data-action="revoke-member" data-id="${esc(m.user_id)}">Remove</button>` : ""}</div></td>
        </tr>`).join("")}</tbody></table></div>` : emptyState("Nobody has been given access yet.")}
      <div class="card" style="margin-top:16px;">
        <div class="section-title" style="margin:0 0 6px;">Adding a client</div>
        <p class="helper-text" style="line-height:1.7;">The person needs an account first. Create it in Supabase → Authentication → Users → Add user (turn on “Auto Confirm User”), then come back here and give them access by email. They can set their own password using “Forgot your password?” on the sign-in page.</p>
        <p class="helper-text" style="line-height:1.7;margin-top:8px;">A username is optional. Set one in Supabase → SQL Editor with <code>update profiles set username = 'novaspa' where id = (select id from auth.users where email = 'client@example.com');</code> — after that they can sign in with either. Lowercase letters, digits, dot, dash or underscore; 3 to 30 characters.</p>
      </div>`;
  }

  function canReadAccessList() {
    return canEdit("project_members") || (isViewOnly() && hasRole(["managing_director"]));
  }

  async function loadMembers() {
    UI.memberError = false;
    // View-only directors can open Project Access, so they must also be
    // allowed to load the list. canEdit() is false for them on purpose.
    if (!canReadAccessList() || !UI.projectId) { D.__members = []; return; }
    try {
      const { data: mem, error } = await SB.from("project_members").select("*").eq("project_id", UI.projectId).is("revoked_at", null);
      if (error) throw error;
      const ids = (mem || []).map((m) => m.user_id);
      if (!ids.length) { D.__members = []; return; }
      const { data: profs, error: profileError } = await SB.from("profiles").select("*").in("id", ids);
      if (profileError) throw profileError;
      D.__members = (mem || []).map((m) => Object.assign({}, m,
        (profs || []).find((p) => p.id === m.user_id) || {}));
    } catch (error) { UI.memberError = true; D.__members = []; }
  }

  async function grantMemberAccess(userId) {
    if (!canEdit("project_members")) throw new Error("You do not have permission to manage access.");
    const { data, error } = await SB.from("project_members").upsert({
      project_id: UI.projectId, user_id: userId, granted_by: ME.id,
      granted_at: new Date().toISOString(), revoked_at: null,
    }, { onConflict: "project_id,user_id" }).select("user_id").single();
    if (error) throw error;
    if (!data) throw new Error("Access was not updated. Please reload and try again.");
  }

  /* ---- every project at once --------------------------------------- */

  // The newest progress reading for a project, since progress is kept as
  // a series of snapshots rather than one number that gets overwritten.
  function latestFor(rows, pid, dateKey) {
    const mine = (rows || []).filter((r) => r.project_id === pid);
    if (!mine.length) return null;
    return mine.slice().sort((a, b) =>
      String(b[dateKey] || b.created_at || "").localeCompare(String(a[dateKey] || a.created_at || "")) || String(b.created_at || "").localeCompare(String(a.created_at || "")))[0];
  }

  function portfolioRow(p) {
    const progress = latestFor(D.progress_snapshots, p.id, "recorded_on");
    const finance = (D.finance_summary || []).find((f) => f.project_id === p.id) || {};
    const stages = (D.milestones || []).filter((m) => m.project_id === p.id);
    const done = stages.filter((m) => /complete/i.test(m.status || "")).length;
    const current = stages.slice().sort((a, b) => (a.sequence || 0) - (b.sequence || 0))
      .find((m) => /progress/i.test(m.status || "")) || null;
    const waiting = (D.approvals || []).filter((a) =>
      a.project_id === p.id && /pending/i.test(a.response || "")).length;
    const openIssues = (D.site_issues || []).filter((i) =>
      i.project_id === p.id && !/closed|resolved/i.test(i.status || "")).length;
    const due = (D.payment_schedule || []).filter((x) =>
      x.project_id === p.id && !/paid/i.test(x.status || ""))
      .sort((a, b) => String(a.due_date || "").localeCompare(String(b.due_date || "")))[0] || null;
    return {
      project: p,
      pct: progress ? Number(progress.overall_pct) || 0 : 0,
      schedule: progress ? progress.schedule_status : null,
      stages: stages.length, done, current, waiting, openIssues, due,
      contract: Number(finance.revised_contract_value || finance.original_contract_value || 0),
      invoiced: Number(finance.total_invoiced || 0),
      paid: Number(finance.total_paid || 0),
      outstanding: Number(finance.outstanding_balance || 0),
    };
  }

  function portfolioHtml() {
    const rows = PROJECTS.map(portfolioRow);
    const sum = (k) => rows.reduce((t, r) => t + (r[k] || 0), 0);
    const withProgress = rows.filter((r) => r.stages || r.pct);
    const avg = withProgress.length
      ? Math.round(withProgress.reduce((t, r) => t + r.pct, 0) / withProgress.length) : 0;
    const attention = rows.filter((r) => /attention|delay|behind/i.test(r.schedule || "")).length;
    const waiting = sum("waiting");

    const kpi = (chip, label, value, note) => `
      <div class="card kpi-card">
        <div class="kpi-chip kpi-chip-${chip.tone}">${icon(chip.icon, 17)}</div>
        <div><div class="kpi-card-label">${esc(label)}</div>
          <div class="kpi-card-value">${value}</div>
          <div class="kpi-card-note">${esc(note)}</div></div>
      </div>`;

    return `
      <div class="page-head"><div><div class="eyebrow">Stanza Team</div>
        <h1 class="page-title">All projects</h1>
        <p class="page-sub">${PROJECTS.length} project${PROJECTS.length === 1 ? "" : "s"} · everything you have access to, read only. Pick one from the menu to work on it.</p></div>
      </div>

      <div class="grid kpi-grid">
        ${kpi({icon: "timeline", tone: "peach"}, "Average progress", avg + "%",
              attention ? `${attention} need attention` : "All on track")}
        ${kpi({icon: "approvals", tone: "mint"}, "Waiting on clients", String(waiting),
              waiting ? "Across all projects" : "Nothing outstanding")}
        ${kpi({icon: "finance", tone: "neutral"}, "Contract value", fmtMMK(sum("contract")),
              "Invoiced " + fmtMMK(sum("invoiced")))}
        ${kpi({icon: "finance", tone: "blush"}, "Outstanding", fmtMMK(sum("outstanding")),
              "Paid " + fmtMMK(sum("paid")))}
      </div>

      <div class="card" style="margin-top:22px;">
        <div class="section-title" style="margin:0 0 4px;">Projects</div>
        <div class="portfolio-list">
          ${rows.map((r) => {
            const p = r.project;
            return `<div class="portfolio-row" data-action="open-project" data-id="${esc(p.id)}" role="button" tabindex="0">
              <div class="portfolio-main">
                <div class="portfolio-name">${esc(p.name)}</div>
                <div class="portfolio-code">${esc(p.code || "")}${p.category ? " · " + esc(p.category) : ""}</div>
                <div class="portfolio-chips">
                  ${r.schedule ? pill(r.schedule) : ""}
                  ${r.waiting ? `<span class="chip chip-warn">${r.waiting} waiting on client</span>` : ""}
                  ${r.openIssues ? `<span class="chip chip-warn">${r.openIssues} open issue${r.openIssues === 1 ? "" : "s"}</span>` : ""}
                </div>
              </div>
              <div class="portfolio-progress">
                <div class="portfolio-bar"><span style="width:${Math.max(0, Math.min(100, r.pct))}%"></span></div>
                <div class="portfolio-sub">${r.pct}% · ${r.done} of ${r.stages} stages</div>
                <div class="portfolio-sub">${r.current ? esc(r.current.name) : "No stage in progress"}</div>
              </div>
              <div class="portfolio-money">
                <div class="portfolio-amount">${fmtMMK(r.outstanding)}</div>
                <div class="portfolio-sub">outstanding</div>
                ${r.due ? `<div class="portfolio-sub">Next: ${fmtDate(r.due.due_date)}</div>` : ""}
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>`;
  }

  /* ---- messages ---------------------------------------------------- */

  // The table holds one row per recipient, grouped by batch_id: the same
  // message sent to five people is five rows. A recipient has exactly one
  // of them; the sender sees all five. Grouping here means the sender
  // reads "sent to 5 · read by 2" instead of the same note five times.
  function noticeBatches() {
    const rows = (D.notifications || []).slice();
    const byBatch = new Map();
    rows.forEach((r) => {
      const b = byBatch.get(r.batch_id) || {
        batch_id: r.batch_id, title: r.title, body: r.body,
        created_at: r.created_at, sender_id: r.sender_id, rows: [],
      };
      b.rows.push(r);
      if (r.created_at < b.created_at) b.created_at = r.created_at;
      byBatch.set(r.batch_id, b);
    });
    return Array.from(byBatch.values()).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }

  function myNotice(batch) {
    return ME ? batch.rows.find((r) => r.recipient_id === ME.id) : null;
  }

  function unreadCount() {
    if (!ME || UI.previewClient) return 0;
    return (D.notifications || []).filter((r) => r.recipient_id === ME.id && !r.read_at).length;
  }

  function canSendNotice() {
    return !UI.previewClient && !isViewOnly()
      && hasRole(["managing_director", "system_admin", "project_manager", "sales"]);
  }

  // Opening the page is what marks a message read, so a client does not
  // have to do anything extra and the sender's count means something.
  async function markNoticesRead() {
    if (!ME || UI.previewClient) return;
    const mine = (D.notifications || []).filter((r) => r.recipient_id === ME.id && !r.read_at);
    if (!mine.length) return;
    const stamp = new Date().toISOString();
    const { error } = await SB.from("notifications")
      .update({ read_at: stamp }).in("id", mine.map((r) => r.id));
    if (error) return;                       // silent: reading is not the point of the visit
    mine.forEach((r) => { r.read_at = stamp; });
    render();
  }

  // Everyone with live access to this project, for the "choose people"
  // list. Not the same as loadMembers(), which only senior staff may run.
  async function loadNoticeAudience() {
    if (!UI.projectId) { D.__audience = []; return; }
    try {
      const { data: mem, error } = await SB.from("project_members")
        .select("user_id").eq("project_id", UI.projectId).is("revoked_at", null);
      if (error) throw error;
      const ids = (mem || []).map((m) => m.user_id).filter((id) => id !== (ME && ME.id));
      if (!ids.length) { D.__audience = []; return; }
      const { data: profs, error: e2 } = await SB.from("profiles")
        .select("id, full_name, email, kind, role, status").in("id", ids);
      if (e2) throw e2;
      D.__audience = (profs || []).filter((p) => p.status === "active");
    } catch (e) { D.__audience = []; }
  }

  function noticesHtml() {
    const batches = noticeBatches();
    const unread = unreadCount();
    return `
      <div class="page-head"><div><div class="eyebrow">${isStaff() && !UI.previewClient ? "Stanza Team" : "Client Portal"}</div>
        <h1 class="page-title">Messages</h1>
        <p class="page-sub">${batches.length
          ? `${batches.length} message${batches.length === 1 ? "" : "s"}${unread ? ` · ${unread} unread` : ""}`
          : "Notes from your Stanza project team."}</p></div>
        ${canSendNotice() ? `<button class="btn btn-primary" data-action="compose-notice">${icon("plus",14)} New message</button>` : ""}
      </div>
      ${batches.length ? `<div class="action-list">${batches.map((b) => {
        const mine = myNotice(b);
        const iSent = ME && b.sender_id === ME.id;
        const read = b.rows.filter((r) => r.read_at).length;
        const meta = iSent
          ? `Sent to ${b.rows.length} · read by ${read}`
          : `${esc(senderName(b))} · ${fmtDateTime(b.created_at)}`;
        return `<div class="action-item notice-item ${mine && !mine.read_at ? "unread" : ""}">
          <div class="action-thumb">${icon("bell", 18)}</div>
          <div class="action-body">
            <div class="action-title">${esc(b.title)}${mine && !mine.read_at ? ` <span class="chip chip-peach">New</span>` : ""}</div>
            <div class="notice-body">${esc(b.body || "")}</div>
            <div class="action-meta">${meta}${iSent ? " · " + fmtDateTime(b.created_at) : ""}</div>
          </div>
        </div>`;
      }).join("")}</div>` : emptyState("No messages yet.")}`;
  }

  function senderName(batch) {
    const list = D.__audience || [];
    const p = list.find((x) => x.id === batch.sender_id);
    if (p) return p.full_name || p.email || "Stanza";
    if (ME && batch.sender_id === ME.id) return "You";
    return "Stanza team";
  }

  function fmtDateTime(v) {
    if (!v) return "";
    const d = new Date(v);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      + " · " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }

  function composeHtml(m) {
    const people = D.__audience || [];
    const clients = people.filter((p) => p.kind === "client").length;
    return wrapModal("New message", `<div class="modal-body" id="notice-form">
      <div class="form-grid">
        <div class="field span-2"><label>Subject</label>
          <input type="text" data-field="title" maxlength="120" placeholder="Site visit on Monday" value="${esc(m.title || "")}"/></div>
        <div class="field span-2"><label>Message</label>
          <textarea data-field="body" rows="5" placeholder="Write the note here.">${esc(m.body || "")}</textarea></div>
        <div class="field span-2"><label>Who receives it</label>
          <select data-field="audience" data-action="notice-audience">
            <option value="all" ${m.audience === "all" ? "selected" : ""}>Everyone on this project (${people.length})</option>
            <option value="clients" ${m.audience === "clients" ? "selected" : ""}>The client only (${clients})</option>
            <option value="people" ${m.audience === "people" ? "selected" : ""}>Choose people…</option>
          </select></div>
        ${m.audience === "people" ? `<div class="field span-2"><label>Choose people</label>
          <div class="notice-people">${people.length ? people.map((p) => `
            <label class="notice-person"><input type="checkbox" data-person="${esc(p.id)}"
              ${(m.chosen || []).includes(p.id) ? "checked" : ""}/>
              <span><strong>${esc(p.full_name || p.email || "Someone")}</strong>
              <span class="helper-text">${esc(p.kind === "client" ? "Client" : (p.role || "staff").replace(/_/g, " "))}</span></span></label>`).join("")
            : `<span class="helper-text">Nobody else has access to this project yet.</span>`}</div></div>` : ""}
        <div class="field span-2"><span class="helper-text">Everyone chosen sees it in the portal straight away. If email is switched on they also get a copy — the portal copy is the one that always arrives.</span></div>
      </div></div>`,
      `<span></span><div style="display:flex;gap:8px;">
        <button class="btn" data-action="close-modal">Cancel</button>
        <button class="btn btn-primary" data-action="send-notice" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Sending…" : "Send"}</button></div>`);
  }

  async function sendNotice() {
    const form = document.getElementById("notice-form");
    const val = (k) => { const el = form.querySelector(`[data-field="${k}"]`); return el ? el.value.trim() : ""; };
    const title = val("title");
    if (!title) return setBanner("error", "Please give the message a subject.");
    const audience = val("audience") || "all";
    const chosen = Array.from(form.querySelectorAll("[data-person]:checked")).map((el) => el.dataset.person);
    if (audience === "people" && !chosen.length) return setBanner("error", "Please choose at least one person.");

    UI.busy = true; render();
    try {
      const { data: batch, error } = await SB.rpc("send_notification", {
        p_project: UI.projectId, p_title: title, p_body: val("body"),
        p_audience: audience, p_user_ids: audience === "people" ? chosen : null,
      });
      if (error) throw error;

      // The message is delivered the moment the rows exist. Email is a
      // courtesy on top, so a mail problem is reported without pretending
      // the message failed.
      let mail = "";
      try {
        const { data: sess } = await SB.auth.getSession();
        const res = await fetch(CFG.supabaseUrl + "/functions/v1/notify-email", {
          method: "POST",
          headers: {
            apikey: CFG.supabaseKey,
            Authorization: "Bearer " + (sess && sess.session ? sess.session.access_token : ""),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ batch_id: batch }),
        });
        const out = await res.json().catch(() => null);
        if (out && out.sent) mail = ` and emailed to ${out.sent}`;
        else if (out && out.reason) mail = " (email is not switched on yet)";
        else if (out && out.failed) mail = " — the email copy could not be sent";
      } catch (e) { mail = " — the email copy could not be sent"; }

      UI.busy = false; UI.modal = null;
      await loadProjectData();
      setBanner("saved", "Message sent" + mail + ".");
    } catch (e) {
      UI.busy = false;
      setBanner("error", (e && e.message) || "The message could not be sent.");
    }
  }

  /* ---- fields ------------------------------------------------------ */

  function approvalLocked(row) {
    return !!row && !!row.approved_once_at && (!row.client_edit_until || Date.now() >= Date.parse(row.client_edit_until));
  }
  function clientApprovalEditable() {
    if (!ME || ME.kind !== 'client' || ME.status !== 'active' || UI.previewClient) return false;
    const m = UI.modal;
    return !m || m.page !== 'approvals' || !approvalLocked((D.approvals || []).find(r => r.id === m.id) || m.draft);
  }
  function approvalHistoryHtml(m) {
    const row = (D.approvals || []).find(r => r.id === m.id) || m.draft;
    const locked = approvalLocked(row);
    const entries = (D.approval_history || []).filter(h => h.approval_id === m.id).sort((a,b) => String(b.occurred_at).localeCompare(String(a.occurred_at)));
    const timestamp = value => value ? new Date(value).toLocaleString() : '—';
    return `<section class="approval-window"><p>${locked ? 'Editing is locked. An administrator must reopen it.' : row.approved_once_at ? 'Client editing closes: ' + esc(timestamp(row.client_edit_until)) : 'After approval, client edits are allowed for one hour.'}</p>
      ${canEdit('approvals') && row.approved_once_at && locked ? `<button class="btn" data-action="reopen-approval" data-id="${esc(m.id)}" ${UI.busy ? 'disabled' : ''}>Reopen for 1 hour</button>` : ''}</section>
      <details class="approval-history"><summary>Approval history (${entries.length})</summary><p class="helper-text">History begins when this feature was enabled. Times use your device timezone.</p>
      ${entries.map(h => `<article><strong>${esc(h.event === 'reopened' ? 'Editing reopened for 1 hour' : h.event === 'history_started' ? 'Existing decision recorded' : h.event)}</strong><p>${esc(h.actor_name)} · ${esc(timestamp(h.occurred_at))}</p><p>${esc(h.before_response || '—')} → ${esc(h.after_response || '—')}</p>${h.before_comment !== h.after_comment ? `<p>Previous comment: ${esc(h.before_comment || '—')}</p><p>New comment: ${esc(h.after_comment || '—')}</p>` : ''}</article>`).join('') || '<p>No history yet.</p>'}</details>`;
  }

  function renderFields(fields, values, readOnly) {
    const visible = fields.filter((f) => {
      if (f.staffOnly && !isStaff()) return false;
      return true;
    });
    return `<div class="form-grid">${visible.map((f) => fieldHtml(f, values[f.key], readOnly && !(f.clientEditable && clientApprovalEditable()))).join("")}</div>`;
  }

  function fieldHtml(f, value, readOnly) {
    const dis = readOnly ? "disabled" : "";
    const cls = f.full ? "span-2" : "";
    let c;
    if (f.type === "textarea") {
      c = `<textarea data-field="${esc(f.key)}" ${dis}>${esc(value)}</textarea>`;
    } else if (f.type === "select") {
      c = `<select data-field="${esc(f.key)}" ${dis}>${f.options.map((o) =>
        `<option value="${esc(o)}" ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    } else if (f.type === "number") {
      c = `<input type="number" data-field="${esc(f.key)}" value="${value === null || value === undefined ? "" : esc(value)}" ${["progress_pct","overall_pct","planned_pct"].includes(f.key) ? 'min="0" max="100" step="1"' : ""} ${dis}/>`;
    } else if (f.type === "date") {
      c = `<input type="date" data-field="${esc(f.key)}" value="${esc(String(value || "").slice(0,10))}" ${dis}/>`;
    } else if (f.type === "time") {
      c = `<input type="time" data-field="${esc(f.key)}" value="${esc(String(value || "").slice(0,5))}" ${dis}/>`;
    } else if (f.type === "url") {
      const link = /^https?:\/\//i.test(String(value || "").trim()) ? String(value).trim() : "";
      c = readOnly
        ? (link ? `<div class="pdf-card"><div class="pdf-glyph">LINK</div><div class="pdf-meta"><div class="pdf-name">External link</div>
             <div class="pdf-sub">${esc(link.slice(0,70))}</div></div><div class="pdf-actions">
             <a class="btn btn-sm btn-primary" href="${esc(link)}" target="_blank" rel="noopener">Open</a></div></div>`
           : `<div class="pdf-card empty"><div class="pdf-glyph">LINK</div><div class="pdf-meta"><div class="pdf-name">No link</div></div></div>`)
        : `<div class="stack-sm"><input type="url" data-field="${esc(f.key)}" value="${esc(value || "")}" placeholder="https://drive.google.com/…" ${dis}/>
           ${link ? `<a class="helper-text" href="${esc(link)}" target="_blank" rel="noopener">Open link ↗</a>` : `<span class="helper-text">Paste a shareable link for very large files.</span>`}</div>`;
    } else if (f.type === "file" || f.type === "image") {
      c = attachmentField(f, readOnly);
    } else {
      c = `<input type="text" data-field="${esc(f.key)}" value="${esc(value || "")}" ${dis}/>`;
    }
    return `<div class="field ${cls}"><label>${esc(f.label)}</label>${c}</div>`;
  }

  function attachmentField(f, readOnly) {
    const m = UI.modal;
    const fileKey = f.fileKey || (f.key === "__preview" ? (SCHEMA[m.page].preview || "file_id") : "file_id");
    const fid = m.draft[fileKey];
    const rec = fid ? fileById(fid) : null;
    const isImg = f.type === "image";
    const url = rec ? urlFor(fid) : "";
    return `<div class="pdf-field">
      ${rec ? `<div class="pdf-card">
          ${isImg && url ? `<img class="image-preview" src="${esc(url)}" alt=""/>` : `<div class="pdf-glyph">${isImg ? "IMG" : "FILE"}</div>`}
          <div class="pdf-meta"><div class="pdf-name">${esc(rec.original_name)}</div>
            <div class="pdf-sub">${esc(fmtBytes(rec.size_bytes))}${rec.visibility === "internal" ? " · internal only" : ""}</div></div>
          <div class="pdf-actions">
            ${/pdf/i.test(rec.mime_type) ? `<button type="button" class="btn btn-sm" data-action="view-file" data-file="${esc(fid)}">${icon("eye",13)} View</button>` : ""}
            <button type="button" class="btn btn-sm btn-primary" data-action="download-file" data-file="${esc(fid)}">${icon("download",13)} Download</button>
            ${!readOnly ? `<button type="button" class="btn btn-sm btn-ghost btn-danger" data-action="detach-file" data-filekey="${esc(fileKey)}">Remove</button>` : ""}
          </div></div>`
        : `<div class="pdf-card empty"><div class="pdf-glyph">${isImg ? "IMG" : "FILE"}</div>
            <div class="pdf-meta"><div class="pdf-name">Nothing attached</div>
            <div class="pdf-sub">${readOnly ? "" : "Up to " + fmtBytes(MAX_UPLOAD) + "."}</div></div></div>`}
      ${!readOnly ? `<input type="file" ${isImg ? 'accept="image/*"' : ""} data-upload="${esc(fileKey)}" data-imgmode="${isImg ? "1" : ""}"/>` : ""}
    </div>`;
  }

  function readFields(container, fields) {
    const out = {};
    fields.forEach((f) => {
      if (f.type === "file" || f.type === "image") return;
      const el = container.querySelector(`input[data-field="${f.key}"], select[data-field="${f.key}"], textarea[data-field="${f.key}"]`);
      if (!el || typeof el.value !== "string") return;
      out[f.key] = f.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value;
    });
    return out;
  }

  /* ---- modal ------------------------------------------------------- */

  function modalHtml() {
    const m = UI.modal;
    if (m.kind === "progress") {
      return wrapModal("Record progress", `<div class="modal-body" id="row-form">
        ${renderFields(PROGRESS_FIELDS, m.draft, false)}</div>`,
        `<span></span><div style="display:flex;gap:8px;">
          <button class="btn" data-action="close-modal">Cancel</button>
          <button class="btn btn-primary" data-action="save-progress" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Saving…" : "Save"}</button></div>`);
    }
    if (m.kind === "account") {
      return wrapModal("Change your password", `<div class="modal-body" id="row-form">
        <div class="form-grid">
          <div class="field span-2"><label>New password</label>
            <input type="password" data-field="p1" autocomplete="new-password"/></div>
          <div class="field span-2"><label>Type it again</label>
            <input type="password" data-field="p2" autocomplete="new-password"/></div>
          <div class="field span-2"><span class="helper-text">At least 8 characters. You stay signed in on this device; anywhere else will need the new password.</span></div>
        </div></div>`,
        `<span></span><div style="display:flex;gap:8px;">
          <button class="btn" data-action="close-modal">Cancel</button>
          <button class="btn btn-primary" data-action="save-password" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Saving…" : "Save password"}</button></div>`);
    }
    if (m.kind === "newproject") {
      return wrapModal("New project", `<div class="modal-body" id="row-form">
        ${renderFields(NEW_PROJECT_FIELDS, m.draft, false)}</div>`,
        `<span></span><div style="display:flex;gap:8px;">
          <button class="btn" data-action="close-modal">Cancel</button>
          <button class="btn btn-primary" data-action="save-new-project" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Creating…" : "Create project"}</button></div>`);
    }
    if (m.kind === "notice") return composeHtml(m);
    if (m.kind === "member") {
      return wrapModal("Give someone access", `<div class="modal-body" id="row-form">
        <div class="field span-2"><label>Their email address</label>
          <input type="email" data-field="email" placeholder="person@example.com"/>
          <span class="helper-text" style="margin-top:6px;">They must already have an account. If not, create one in Supabase first.</span></div>
        </div>`,
        `<span></span><div style="display:flex;gap:8px;">
          <button class="btn" data-action="close-modal">Cancel</button>
          <button class="btn btn-primary" data-action="save-member" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Adding…" : "Give access"}</button></div>`);
    }

    const s = SCHEMA[m.page];
    const readOnly = !canEdit(m.page, m.isNew ? "INSERT" : "UPDATE");
    const title = m.isNew ? "Add " + s.label.replace(/s$/, "") : (m.draft[s.title] || s.label);
    return wrapModal(String(title).slice(0, 70),
      `<div class="modal-body" id="row-form">${renderFields(s.fields, m.draft, readOnly)}${m.page === "approvals" && !m.isNew ? approvalHistoryHtml(m) : ""}</div>`,
      `${canEdit(m.page, "DELETE") && !m.isNew ? `<button class="btn btn-ghost btn-danger" data-action="delete-row">${icon("trash",14)} Delete</button>` : "<span></span>"}
       <div style="display:flex;gap:8px;">
         <button class="btn" data-action="close-modal">${readOnly && !hasClientEditable(s) ? "Close" : "Cancel"}</button>
         ${(!readOnly || hasClientEditable(s)) ? `<button class="btn btn-primary" data-action="save-row" ${UI.busy ? "disabled" : ""}>${UI.busy ? "Saving…" : "Save"}</button>` : ""}
       </div>`);
  }
  function hasClientEditable(s) { return clientApprovalEditable() && s.fields.some((f) => f.clientEditable); }

  function wrapModal(title, body, foot) {
    return `<div class="modal-overlay" data-action="close-modal"><div class="modal">
      <div class="modal-head"><div class="modal-title">${esc(title)}</div>
        <button class="icon-btn" data-action="close-modal" aria-label="Close">${icon("close")}</button></div>
      ${UI.modal && UI.modal.saveError ? `<div class="banner error" role="alert" style="margin:12px 20px;">${esc(UI.modal.saveError)}</div>` : ""}${body}<div class="modal-foot">${foot}</div></div></div>`;
  }

  const NEW_PROJECT_FIELDS = [
    { key: "name", label: "Project name", full: true },
    { key: "code", label: "Project code (must be unique)" },
    { key: "client_company", label: "Client company", full: true },
  ];

  const PROGRESS_FIELDS = [
    { key: "overall_pct", label: "Overall complete (%)", type: "number" },
    { key: "planned_pct", label: "Planned by now (%)", type: "number" },
    { key: "schedule_status", label: "Schedule", type: "select", options: SELECT.scheduleStatus },
    { key: "budget_status", label: "Budget", type: "select", options: SELECT.budgetStatus },
    { key: "recorded_on", label: "Date", type: "date" },
    { key: "note", label: "Note for the client", full: true, type: "textarea" },
  ];

  /* ---- PDF viewer -------------------------------------------------- */

  // Every reason the preview cannot be shown says which reason it is and
  // offers the download, rather than leaving a grey rectangle and a hint in
  // the footer telling people to work it out themselves.
  function pdfFallbackHtml(fileId, headline, detail) {
    return `<div class="pdf-fallback"><span style="color:var(--text-faint);">${icon("pdf",34)}</span>
      <div class="pdf-fallback-head">${esc(headline)}</div>
      ${detail ? `<div class="pdf-fallback-note">${esc(detail)}</div>` : ""}
      <button class="btn btn-primary" data-action="download-file" data-file="${esc(fileId)}">${icon("download",14)} Download</button></div>`;
  }

  function pdfViewerHtml() {
    const v = UI.pdfView;
    let body;
    if (v.tooBig) {
      body = pdfFallbackHtml(v.fileId, "This drawing is too large to show in the page",
        `${v.size} — the browser's viewer has to fetch all of it before anything appears, and usually gives up. Downloading is quicker and it opens properly.`);
    } else if (v.failed) {
      body = pdfFallbackHtml(v.fileId, "The preview couldn't be loaded",
        "The link may have expired while the file was opening. Downloading still works.");
    } else if (!canPreviewPdf()) {
      body = pdfFallbackHtml(v.fileId, "This browser can't show PDFs inside a page", "");
    } else {
      body = `<div class="pdf-loading" data-pdf-loading><span class="pdf-spinner" aria-hidden="true"></span>
          <div>Opening ${esc(v.name)}${v.size ? " · " + esc(v.size) : ""}…</div></div>
        <object data="${esc(v.url)}" type="application/pdf" data-pdf-object><iframe src="${esc(v.url)}" title="${esc(v.name)}"></iframe></object>`;
    }
    return `<div class="pdf-viewer-overlay" data-action="close-pdf-bg"><div class="pdf-viewer">
      <div class="pdf-viewer-head"><span style="color:var(--danger);display:flex;">${icon("pdf",18)}</span>
        <div class="pdf-viewer-title">${esc(v.name)}</div>
        <button class="btn btn-sm" data-action="download-file" data-file="${esc(v.fileId)}">${icon("download",13)} Download</button>
        <button class="icon-btn" data-action="close-pdf" aria-label="Close">${icon("close")}</button></div>
      <div class="pdf-viewer-body">${body}</div>
      <div class="pdf-viewer-foot"><span>${esc(v.size)}</span><span>${v.tooBig || v.failed ? "" : "Still blank after a while? Use Download."}</span></div>
    </div></div>`;
  }
  function canPreviewPdf() { try { return navigator.pdfViewerEnabled !== false; } catch (e) { return true; } }

  async function openPdf(fileId) {
    const f = fileById(fileId);
    if (!f || f.deleted_at) return;
    const size = fmtBytes(f.size_bytes);

    // Say straight away why a huge drawing is not going to be shown here,
    // instead of opening a viewer that will sit grey and then fail.
    if ((Number(f.size_bytes) || 0) > INLINE_PDF_LIMIT) {
      UI.pdfView = { fileId, url: "", name: f.original_name, size, tooBig: true };
      return render();
    }

    try {
      // Always mint a fresh link rather than reusing a cached one that may
      // have minutes left on it: the browser's viewer keeps range-requesting
      // the file as someone scrolls, and those requests fail once it expires.
      // Its life is set from the size, so a slow read cannot outlast it.
      const { data, error } = await SB.storage.from(BUCKET)
        .createSignedUrl(f.storage_path, Math.max(HOUR, linkLife(f.size_bytes)));
      if (error || !data || !data.signedUrl) throw error || new Error("No preview link was returned.");
      const url = data.signedUrl;
      SIGNED.set(f.storage_path, { url, expires: Date.now() + Math.max(HOUR, linkLife(f.size_bytes)) * 1000 });

      // One byte, to find out now whether the link actually works. Without
      // this a dead link shows as a blank rectangle with no explanation.
      let ok = true;
      try {
        const probe = await fetch(url, { headers: { Range: "bytes=0-0" } });
        ok = probe.ok || probe.status === 206;
      } catch (e) { ok = false; }

      UI.pdfView = { fileId, url, name: f.original_name, size, failed: !ok };
      render();
    } catch (error) {
      UI.pdfView = { fileId, url: "", name: f.original_name, size, failed: true };
      render();
    }
  }

  /* ---------------------------------------------------------------- */
  /* Events                                                            */
  /* ---------------------------------------------------------------- */

  const searchRender = debounce((pos) => {
    render();
    const el = document.querySelector(".search-input");
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
  }, 250);

  function syncForm() {
    const ff = document.getElementById("row-form");
    if (!ff || !UI.modal) return;
    /* Modals come in two shapes: a `kind` (a one-off form) or a `page`
       (a record from one of the schema-driven tables). Anything with a
       kind reads its own fields at save time, so only the second shape
       is synced here — the earlier version fell through to
       SCHEMA[undefined] and threw on every click. */
    if (UI.modal.kind === "progress") Object.assign(UI.modal.draft, readFields(ff, PROGRESS_FIELDS));
    else if (UI.modal.kind) { /* newproject, member: read at save time */ }
    else if (SCHEMA[UI.modal.page]) Object.assign(UI.modal.draft, readFields(ff, SCHEMA[UI.modal.page].fields));
    const sf = document.getElementById("settings-form");
    if (sf) Object.assign(SETTINGS, readFields(sf, SETTINGS_FIELDS));
  }
  function syncProjectForm() {
    const pf = document.getElementById("project-form");
    if (pf && project()) Object.assign(project(), readFields(pf, PROJECT_FIELDS));
  }

  const WRITE_ACTIONS = new Set(["reopen-approval","new-row", "save-row", "delete-row", "detach-file", "record-progress", "save-progress", "save-settings", "save-project", "new-project", "save-new-project", "save-finance", "open-account", "save-password", "add-member", "save-member", "revoke-member",
                                 "compose-notice", "send-notice"]);
  // Still barred in Client View, because nothing there should act for real.
  const OWN_ACCOUNT_ACTIONS = new Set(["open-account", "save-password"]);

  document.addEventListener("click", async (e) => {
    const anchor = e.target.closest("a[href]");
    if (anchor && !anchor.dataset.action && anchor.getAttribute("href") !== "#") return;
    const t = e.target.closest("[data-action]");
    if (!t) return;
    const a = t.dataset.action;
    if (a === "toggle-password") {
      const input = document.getElementById(t.dataset.target);
      if (!input || !["password", "text"].includes(input.type)) return;
      const showing = input.type === "password";
      input.type = showing ? "text" : "password";
      t.textContent = showing ? "Hide" : "Show";
      t.setAttribute("aria-pressed", String(showing));
      const label = input.labels && input.labels[0] ? input.labels[0].textContent.toLowerCase() : "password";
      t.setAttribute("aria-label", (showing ? "Hide " : "Show ") + label);
      return;
    }
    if (UI.previewClient && WRITE_ACTIONS.has(a)) {
      return setBanner("readonly", "Client View is read-only. Switch to Admin to make changes.");
    }
    // Your own password is yours. View-only describes what someone may do
    // to the projects, not whether they may secure their own sign-in - and
    // the managing director could not change theirs at all before this.
    if (isViewOnly() && WRITE_ACTIONS.has(a) && !OWN_ACCOUNT_ACTIONS.has(a)) {
      return setBanner("readonly", "Your account has view-only access. Ask the Product Owner to make this change.");
    }
    if ((a === "close-modal" || a === "close-pdf-bg") && e.target !== t) return;
    if (a !== "search") {
      const sf = document.getElementById("settings-form");
      if (sf) Object.assign(SETTINGS, readFields(sf, SETTINGS_FIELDS));
      syncProjectForm();
      const finf = document.getElementById("finance-form");
      if (finf) Object.assign(financeSummary(), readFields(finf, FINANCE_FIELDS));
      syncForm();
    }

    try {
      switch (a) {
        case 'reopen-approval': {
          if (!canEdit('approvals') || UI.busy) return;
          const row = (D.approvals || []).find(r => r.id === t.dataset.id);
          if (!row || !approvalLocked(row)) return;
          UI.busy = true; render();
          try {
            const {data,error} = await SB.from('approvals').update({reopen_count:(row.reopen_count || 0)+1}).eq('id',row.id).eq('reopen_count',row.reopen_count || 0).select('id').single();
            if(error) throw error;
            if(!data) throw new Error('The approval changed. Reload and try again.');
            await loadProjectData(); UI.modal = null;
            setBanner('saved','Client editing reopened for one hour. The action is recorded in history.');
          } finally { UI.busy = false; render(); }
          return;
        }

        case 'toggle-glass-motion': {
          const hero = t.closest('.dashboard-hero');
          if (!hero) return;
          const paused = hero.classList.toggle('glass-motion-paused');
          t.setAttribute('aria-pressed', String(paused));
          t.setAttribute('aria-label', paused ? 'Resume decorative motion' : 'Pause decorative motion');
          t.textContent = paused ? 'Resume motion' : 'Pause motion';
          return;
        }
        case 'start-walkthrough': {
          const r = visible(D.walkthroughs).find(r => r.id === t.dataset.id);
          const url = r && walkthroughUrl(r.external_url);
          if (!r || r.status !== 'Ready' || (!url && !r.model)) return;
          const host = document.getElementById('walkthrough-player-' + r.id);
          if (!host) return;
          if (walkthroughCleanup) { walkthroughCleanup(); walkthroughCleanup = null; }
          if (r.mode === '3D walkthrough') {
            host.textContent = 'Loading 3D walkthrough…';
            try {
              const {mountWalkthrough} = await import('./walkthrough-viewer.js');
              if (!host.isConnected) return;
              walkthroughCleanup = mountWalkthrough(host,r.model);
            } catch(error) { host.textContent = 'The 3D viewer could not start. Please use a WebGL-enabled browser and try again.'; }
            return;
          }
          host.innerHTML = r.mode === 'Video'
            ? `<video class="walkthrough-player" src="${esc(url)}" controls playsinline preload="metadata">Your browser cannot play this video. Use Open in new tab.</video>`
            : `<iframe class="walkthrough-player" src="${esc(url)}" title="${esc(r.title)}" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms" allow="fullscreen; autoplay" referrerpolicy="no-referrer" allowfullscreen></iframe>`;
          return;
        }

        case "retry-project": {
          const loading = loadProjectData(); render(); await loading; return render();
        }
        case "retry-members": await loadMembers(); return render();
        case "toggle-sidebar": UI.sidebarOpen = !UI.sidebarOpen; return render();
        case "close-sidebar": UI.sidebarOpen = false; return render();
        case "go-forgot": UI.screen = "forgot"; UI.authError = UI.authNote = null; return render();
        case "go-login": UI.screen = "login"; UI.authError = UI.authNote = null; return render();
        case "sign-in": return doSignIn();
        case "send-reset": return doSendReset();
        case "set-password": return doSetPassword();
        case "sign-out": return doSignOut();

        case "goto": {
          e.preventDefault();
          UI.page = t.dataset.page; UI.search = ""; UI.filter = "All"; UI.sidebarOpen = false; UI.banner = null;
          if (UI.page === "access") await loadMembers();
          if (UI.page === "notices") { render(); await markNoticesRead(); return; }
          return render();
        }
        case "set-filter": UI.filter = t.dataset.filter; return render();

        case "new-row": {
          const page = t.dataset.page, s = SCHEMA[page];
          const draft = {};
          if (s.order === "sequence") {
            draft.sequence = Math.max(0, ...(D[s.table] || []).map(r => Number(r.sequence) || 0)) + 1;
          }
          s.fields.forEach((f) => { draft[f.key] = f.type === "select" ? f.options[0] : ""; });
          if (s.fields.some((f) => f.key === "visibility")) draft.visibility = "client";
          UI.modal = { page, id: null, isNew: true, draft };
          return render();
        }
        case "open-row": {
          const page = t.dataset.page, s = SCHEMA[page];
          const row = (D[s.table] || []).find((r) => String(r.id) === t.dataset.id);
          if (!row) return;
          UI.page = page;
          UI.modal = { page, id: row.id, isNew: false, draft: clone(row) };
          return render();
        }
        case "close-modal": UI.modal = null; return render();
        case "close-pdf": case "close-pdf-bg": UI.pdfView = null; return render();

        case "save-row": return saveModal();
        case "delete-row": {
          if (!confirm("Delete this record? This cannot be undone.")) return;
          const s = SCHEMA[UI.modal.page];
          UI.busy = true; render();
          await deleteRow(s.table, UI.modal.id);
          UI.modal = null; UI.busy = false;
          await loadProjectData();
          return setBanner("saved", "Deleted.");
        }

        case "view-file": e.preventDefault(); return openPdf(t.dataset.file);
        case "download-file": e.preventDefault(); return downloadFile(t.dataset.file);
        case "detach-file": {
          e.preventDefault();
          UI.modal.draft[t.dataset.filekey] = null;
          return render();
        }

        case "record-progress": {
          if (!canEdit('progress_snapshots','INSERT')) return;
          const latest = (D.progress_snapshots || [])[0] || {};
          UI.modal = { kind: "progress", draft: {
            overall_pct: latest.overall_pct ?? 0, planned_pct: latest.planned_pct ?? 0,
            schedule_status: latest.schedule_status || "On Track", budget_status: latest.budget_status || "On Track",
            recorded_on: new Date().toLocaleDateString('en-CA'), note: "" } };
          // Use local calendar date without depending on locale formatting.
          const now = new Date();
          UI.modal.draft.recorded_on = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
          return render();
        }
        case "save-progress": {
          if (UI.busy || !canEdit('progress_snapshots','INSERT') || !UI.modal) return;
          const modal = UI.modal;
          modal.saveError = null;
          try {
            for (const key of ['overall_pct','planned_pct']) {
              const value = modal.draft[key];
              if (value === null || value === '' || !Number.isInteger(Number(value)) || Number(value)<0 || Number(value)>100) throw new Error('Enter percentages as whole numbers from 0 to 100.');
            }
            if (!modal.draft.recorded_on) throw new Error('Please enter the progress date.');
            UI.busy = true; render();
            const payload = Object.assign({}, modal.draft, {project_id:UI.projectId,recorded_by:ME.id});
            const {error} = await SB.from('progress_snapshots').insert(payload);
            if (error) throw error;
            await loadProjectData();
            UI.busy = false; UI.modal = null;
            return setBanner('saved','Overall progress saved.');
          } catch (error) {
            UI.busy = false; modal.saveError = error.message || 'Could not save progress. Please try again.';
            return render();
          }
        }

        case "save-settings": {
          UI.busy = true; render();
          const payload = {}; SETTINGS_FIELDS.forEach((f) => { payload[f.key] = SETTINGS[f.key] ?? ""; });
          const { error } = await SB.from("portal_settings").update(payload).eq("id", 1);
          UI.busy = false;
          if (error) return setBanner("error", error.message);
          await loadSettings();
          return setBanner("saved", "Saved.");
        }

        case "save-project": {
          UI.busy = true; render();
          const p = project();
          const payload = {};
          PROJECT_FIELDS.forEach((f) => { payload[f.key] = p[f.key] === "" ? null : p[f.key]; });
          const { error } = await SB.from("projects").update(payload).eq("id", p.id);
          UI.busy = false;
          if (error) return setBanner("error", error.message);
          await loadProjects();
          return setBanner("saved", "Project details saved.");
        }
        case "new-project":
          UI.modal = { kind: "newproject", draft: { name: "", code: "", client_company: "" } };
          return render();
        case "save-new-project": {
          const ff = document.getElementById("row-form");
          const d = readFields(ff, NEW_PROJECT_FIELDS);
          if (!d.name || !d.code) return setBanner("error", "A project needs a name and a code.");
          if (!canEdit("projects")) return setBanner("error", "You do not have permission to create a project.");
          UI.busy = true; render();
          let clientId = null;
          if (d.client_company) {
            const { data: c, error: ce } = await SB.from("clients")
              .insert({ company_name: d.client_company }).select().single();
            if (ce) {
              UI.busy = false;
              if (UI.modal) { UI.modal.draft = d; UI.modal.saveError = ce.message; }
              return render();
            }
            clientId = c.id;
          }
          const { data: proj, error } = await SB.from("projects")
            .insert({ name: d.name, code: d.code, client_id: clientId }).select().single();
          UI.busy = false;
          if (error) {
            if (UI.modal) { UI.modal.draft = d; UI.modal.saveError = error.message; }
            return render();
          }
          UI.modal = null;
          await loadProjects();
          UI.projectId = proj.id;
          await loadProjectData();
          UI.page = "project";
          return setBanner("saved", "Project created. You have been added to it automatically.");
        }

        case "save-finance": {
          UI.busy = true; render();
          const ff = document.getElementById("finance-form");
          const vals = readFields(ff, FINANCE_FIELDS);
          const row = Object.assign({ project_id: UI.projectId }, vals);
          Object.keys(row).forEach((k) => { if (row[k] === "") row[k] = null; });
          const { error } = await SB.from("finance_summary")
            .upsert(row, { onConflict: "project_id" });
          UI.busy = false;
          if (error) return setBanner("error", error.message);
          await loadProjectData();
          return setBanner("saved", "Finance summary saved.");
        }

        case "set-preview": {
          UI.previewClient = t.dataset.preview === "1";
          UI.modal = null; UI.pdfView = null;
          UI.page = "overview"; UI.search = ""; UI.filter = "All"; UI.sidebarOpen = false;
          UI.banner = UI.previewClient
            ? { type: "readonly", text: "Client View — this is what the client sees. Internal records are hidden and nothing can be edited." }
            : null;
          return render();
        }
        case "open-account": UI.modal = { kind: "account", draft: {} }; return render();
        case "save-password": {
          const p1 = (document.querySelector('#row-form input[data-field="p1"]') || {}).value || "";
          const p2 = (document.querySelector('#row-form input[data-field="p2"]') || {}).value || "";
          if (p1.length < 8) return setBanner("error", "Please use at least 8 characters.");
          if (p1 !== p2) return setBanner("error", "The two passwords don't match.");
          UI.busy = true; render();
          const { error } = await SB.auth.updateUser({ password: p1 });
          UI.busy = false; UI.modal = null;
          if (error) return setBanner("error", error.message);
          return setBanner("saved", "Password changed.");
        }

        case "open-project": {
          UI.projectId = t.dataset.id; UI.page = "overview";
          UI.search = ""; UI.filter = "All"; UI.banner = null;
          const loading = loadProjectData();
          render();
          await loading;
          return render();
        }

        case "compose-notice": {
          if (!canSendNotice()) return setBanner("error", "You do not have permission to send messages.");
          await loadNoticeAudience();
          UI.modal = { kind: "notice", audience: "all", chosen: [] };
          return render();
        }
        case "send-notice": return sendNotice();

        case "add-member": UI.modal = { kind: "member", draft: {} }; return render();
        case "save-member": {
          const el = document.querySelector('#row-form input[data-field="email"]');
          const email = (el && el.value || "").trim().toLowerCase();
          if (!email) return setBanner("error", "Please enter an email address.");
          UI.busy = true; render();
          const { data: prof, error: profileError } = await SB.from("profiles").select("id, full_name").ilike("email", email).maybeSingle();
          if (profileError) throw profileError;
          if (!prof) { UI.busy = false; return setBanner("error", "No account with that email yet. Create it in Supabase first, then try again."); }
          await grantMemberAccess(prof.id);
          UI.busy = false; UI.modal = null;
          await loadMembers();
          return setBanner("saved", "Access granted to " + (prof.full_name || email) + ".");
        }
        case "revoke-member": {
          if (!confirm("Remove this person's access to the project?")) return;
          const { error } = await SB.from("project_members").update({ revoked_at: new Date().toISOString() })
            .eq("project_id", UI.projectId).eq("user_id", t.dataset.id);
          if (error) return setBanner("error", error.message);
          await loadMembers();
          return setBanner("saved", "Access removed.");
        }
      }
    } catch (err) {
      UI.busy = false;
      setBanner("error", (err && err.message) || "Something went wrong.");
    }
  });

  async function saveModal() {
    if (UI.busy || !UI.modal) return;
    syncForm();
    const m = UI.modal, s = SCHEMA[m.page];
    m.saveError = null;
    UI.busy = true; render();
    try {
      await saveRow(s.table, m.draft, m.id);
      UI.modal = null; UI.busy = false;
      await loadProjectData();
      setBanner("saved", "Saved.");
    } catch (err) {
      UI.busy = false;
      m.saveError = err.message || "Couldn't save that. Please try again.";
      render();
    }
  }

  document.addEventListener("change", async (e) => {
    // Switching who receives the message redraws the modal, so keep what
    // has already been typed rather than making the person start again.
    if (e.target.matches('[data-action="notice-audience"]') && UI.modal && UI.modal.kind === "notice") {
      const form = document.getElementById("notice-form");
      const read = (k) => { const el = form && form.querySelector(`[data-field="${k}"]`); return el ? el.value : ""; };
      UI.modal.title = read("title");
      UI.modal.body = read("body");
      UI.modal.chosen = Array.from(document.querySelectorAll("[data-person]:checked")).map((el) => el.dataset.person);
      UI.modal.audience = e.target.value;
      return render();
    }
    if (e.target.matches('[data-action="switch-project"]')) {
      UI.projectId = e.target.value; UI.page = "overview"; UI.search = ""; UI.filter = "All";
      UI.sidebarOpen = false;   // on a phone the menu covers the page it just opened
      const loading = loadProjectData();
      render();
      await loading;
      return render();
    }
    const up = e.target.closest("[data-upload]");
    if (up && up.files && up.files[0]) {
      if (UI.previewClient || !UI.modal || !canEdit(UI.modal.page, UI.modal.isNew ? "INSERT" : "UPDATE")) {
        return setBanner("readonly", "You do not have permission to upload here.");
      }
      const fileKey = up.dataset.upload;
      const file = up.files[0];
      syncForm();
      UI.busy = true; render();
      try {
        const s = SCHEMA[UI.modal.page];
        const category = up.dataset.imgmode ? (UI.modal.page === "site_media" ? "site_photo" : UI.modal.page === "materials" ? "material_sample" : "design")
                                            : guessCategory(UI.modal.page);
        const vis = UI.modal.draft.visibility || "internal";
        const rec = await uploadFile(file, category, vis);
        UI.modal.draft[fileKey] = rec.id;
        UI.busy = false;
        render();
      } catch (err) {
        UI.busy = false;
        setBanner("error", err.message || "Upload failed.");
      }
    }
  });
  function guessCategory(page) {
    return ({ design_revisions: "design", documents: "contract", invoices: "invoice",
              quotations: "quotation", meetings: "meeting_minutes", site_media: "site_photo",
              materials: "material_sample", variation_orders: "other" })[page] || "other";
  }

  document.addEventListener("input", (e) => {
    if (e.target.classList && e.target.classList.contains("search-input")) {
      UI.search = e.target.value;
      searchRender(e.target.selectionStart);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && UI.pdfView) { UI.pdfView = null; return render(); }
    if (e.key === "Escape" && UI.modal) { UI.modal = null; return render(); }
    if (e.key === "Enter" && (e.target.id === "f-password" || e.target.id === "f-email")) {
      e.preventDefault();
      if (UI.screen === "login") doSignIn();
      else if (UI.screen === "forgot") doSendReset();
    }
  });

  /* ---------------------------------------------------------------- */
  /* Boot                                                              */
  /* ---------------------------------------------------------------- */

  async function enterApp() {
    UI.screen = "loading"; render();
    try {
      const ok = await loadMe();
      if (!ok) { UI.screen = "login"; return render(); }
      await Promise.all([loadProjects(), loadSettings()]);
      await loadProjectData();
      UI.screen = "app"; UI.page = "overview";
      render();
      startAutoRefresh();
    } catch (err) {
      stopAutoRefresh();
      UI.screen = "login";
      UI.authError = (err && err.message) || "The portal could not be loaded. Please try again.";
      render();
    }
  }

  async function boot() {
    // A password-recovery link lands here with a session already attached.
    SB.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") { UI.screen = "reset"; UI.authError = null; render(); }
    });
    try {
      const { data: { session } } = await SB.auth.getSession();
      const hash = window.location.hash || "";
      if (/type=recovery/.test(hash)) { UI.screen = "reset"; return render(); }
      if (session) return enterApp();
      UI.screen = "login"; render();
    } catch (err) {
      UI.screen = "login";
      UI.authError = "The portal could not be loaded. Please try again.";
      render();
    }
  }

  boot();
})();
