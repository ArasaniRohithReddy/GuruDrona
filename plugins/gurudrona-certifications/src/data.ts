import type { GlossaryTerm, Lesson, Question, Track } from "./contract.ts";

/**
 * Original starter curriculum written for GuruDrona.
 * Domain structure/weights follow Microsoft's published skills outlines
 * (facts); every lesson text and question here is original practice
 * material — not real exam questions and not copied from any course site.
 */

function q(
  id: string, trackId: string, domainId: string, prompt: string,
  options: string[], answer: number, explanation: string,
): Question {
  return { id, trackId, domainId, prompt, options, answer, explanation };
}

export const QUESTIONS: Question[] = [
  // ---- AZ-900 · Domain 1: Cloud Concepts ----
  q("az900-q01", "az-900", "cloud-concepts", "Which statement best defines cloud computing?",
    ["Buying servers and housing them in your own building", "On-demand delivery of computing services over the internet, paid for by usage", "Storing files on a USB drive for portability", "A single very powerful computer owned by the provider"], 1,
    "Cloud computing is on-demand delivery of compute, storage, networking and other services over the internet, typically billed by consumption."),
  q("az900-q02", "az-900", "cloud-concepts", "A school's exam website is idle most of the month but crashes on results day. Which cloud benefit matters most here?",
    ["No need to write application code", "Capital expenditure instead of operational expenditure", "Elasticity: capacity scales out for the spike and back in afterwards", "Hardware ownership stays with the school"], 2,
    "Elasticity plus consumption pricing fits spiky, temporary demand: scale out for the event, scale in after, pay for what was used."),
  q("az900-q03", "az-900", "cloud-concepts", "Which pair are essential characteristics of cloud computing (NIST)?",
    ["Long-term hardware contracts and manual provisioning", "On-demand self-service and measured service", "Fixed capacity and up-front purchase", "Single-tenant hardware only"], 1,
    "On-demand self-service (provision in minutes, no purchase process) and measured service (metered, billed by usage) are two of the five essentials."),
  q("az900-q04", "az-900", "cloud-concepts", "In a public cloud, who is responsible for the physical datacenter and hosts?",
    ["The customer", "The customer's internet provider", "Shared 50/50 with the customer", "The cloud provider"], 3,
    "Physical datacenters, hosts and networking are always the provider's job in the shared responsibility model."),
  q("az900-q05", "az-900", "cloud-concepts", "Which scenario best fits a private cloud?",
    ["Renting public Azure services over the internet", "Dedicated infrastructure used by one organisation, often for compliance or control", "Keeping servers in your own office with no cloud tooling", "Buying consumer laptops for staff"], 1,
    "A private cloud gives cloud-style self-service on dedicated<html> infrastructure for one organisation — more control, full cost."),
  q("az900-q06", "az-900", "cloud-concepts", "A team wants to host a web app without managing operating systems or patching. Which service model fits, and what is the Azure example?",
    ["IaaS — Azure Virtual Machines", "PaaS — Azure App Service", "SaaS — Microsoft 365", "On-premises servers"], 1,
    "PaaS: the provider manages infrastructure and platform; you bring code and data. App Service is the classic Azure example."),
  q("az900-q07", "az-900", "cloud-concepts", "In the shared responsibility model, which item is always the customer's responsibility?",
    ["Physical datacenter security", "Network backbone maintenance", "Your data, accounts and identities", "Host hardware repair"], 2,
    "Data, devices, accounts and identities stay the customer's in every model; the layers between shift with IaaS/PaaS/SaaS."),
  q("az900-q08", "az-900", "cloud-concepts", "Moving spending from buying servers up front to paying monthly for rented capacity changes CapEx into what?",
    ["OpEx", "SLA credits", "Depreciation", "A capital grant"], 0,
    "Cloud turns IT spend from capital expenditure (buy assets) into operational expenditure (pay per use)."),
  q("az900-q09", "az-900", "cloud-concepts", "Which statement about scalability is correct?",
    ["Scale-up means adding more machines; scale-out means a bigger machine", "Scale-up (vertical) resizes one machine; scale-out (horizontal) adds instances", "Scalability and elasticity are identical terms", "Scaling only applies to storage"], 1,
    "Vertical scaling changes one resource's size; horizontal scaling adds/removes instances. Elasticity is scaling made automatic."),
  q("az900-q10", "az-900", "cloud-concepts", "A serverless function runs only when an event occurs and bills by execution time. Which benefit does this demonstrate?",
    ["Fixed monthly capacity", "Consumption-based model with scale-to-zero behaviour", "Manual provisioning of servers per request", "Up-front hardware purchase"], 1,
    "Serverless: the provider allocates resources automatically per event and you pay for execution, scaling to zero between events."),
  q("az900-q11", "az-900", "cloud-concepts", "Which is a reason NOT to move a workload to the public cloud?",
    ["Demand is spiky and unpredictable", "Workload must run next to factory equipment with sub-millisecond latency", "You want capacity in minutes", "You prefer OpEx billing"], 1,
    "Ultra-low local latency next to physical equipment is a classic reason to keep a workload on premises (or hybrid/edge)."),
  q("az900-q12", "az-900", "cloud-concepts", "High availability in Azure is primarily achieved by:",
    ["Buying one very large server", "Redundancy across zones/instances behind load balancing, expressed as an SLA percentage", "Manual failover tickets", "Disabling monitoring"], 1,
    "HA = redundancy (zones, multiple instances, load balancing); the SLA percentage (e.g. 99.9%) states the commitment."),

  // ---- AZ-900 · Domain 2: Architecture & Services ----
  q("az900-q13", "az-900", "architecture-services", "What is the correct Azure management hierarchy, highest to lowest?",
    ["Resources → resource groups → subscriptions → management groups", "Management groups → subscriptions → resource groups → resources", "Resource groups → management groups → subscriptions → resources", "Subscriptions → resources → management groups → resource groups"], 1,
    "Management groups contain subscriptions; subscriptions contain resource groups; resource groups contain resources. Policies/RBAC inherit downward."),
  q("az900-q14", "az-900", "architecture-services", "Availability zones differ from a single datacenter because zones are:",
    ["Physically separate locations with independent power, cooling and networking inside one region", "Different names for the same building", "Only for sovereign clouds", "Cheaper single-server rooms"], 0,
    "Zones are separate datacenter locations in a region with independent utilities — spreading across zones survives a zone failure."),
  q("az900-q15", "az-900", "architecture-services", "Which compute choice fits running unmodified legacy Windows apps where you must control the OS?",
    ["Azure Functions", "Virtual Machines (IaaS)", "Microsoft 365", "Azure Cache for Redis"], 1,
    "VMs give a full OS you manage — maximum control, maximum responsibility (IaaS)."),
  q("az900-q16", "az-900", "architecture-services", "Which pairing is correct?",
    ["Blob Storage — shared network file drive", "Azure Files — SMB/NFS file shares", "Managed Disks — object storage for videos", "Queue Storage — relational database"], 1,
    "Azure Files provides SMB/NFS shares; Blob is object storage; disks attach to VMs; queues are messaging."),
  q("az900-q17", "az-900", "architecture-services", "Which redundancy option keeps copies across three availability zones in the primary region?",
    ["LRS", "GRS", "ZRS", "RA-GRS"], 2,
    "ZRS = zone-redundant storage: three copies across three zones in the primary region."),
  q("az900-q18", "az-900", "architecture-services", "A storage account name must be:",
    ["Any display name with spaces", "Globally unique, 3–24 lowercase letters and numbers", "The same in every region", "Chosen by Microsoft"], 1,
    "Storage account names are globally unique DNS labels: 3–24 chars, lowercase letters and numbers only."),
  q("az900-q19", "az-900", "architecture-services", "Which service is Microsoft's cloud identity system for sign-in, MFA and conditional access?",
    ["Azure Firewall", "Microsoft Entra ID", "Azure DNS", "Azure Arc"], 1,
    "Entra ID (formerly Azure AD) handles identities, SSO, MFA and Conditional Access policies."),
  q("az900-q20", "az-900", "architecture-services", "An RBAC role assignment combines which three things?",
    ["Principal, role definition, and scope", "Region, SKU, and tier", "Policy, lock, and tag", "Subnet, NSG, and route"], 0,
    "RBAC = security principal + role definition (e.g. Contributor) + scope (MG/subscription/RG/resource), inherited downward."),
  q("az900-q21", "az-900", "architecture-services", "Zero Trust's guiding principles are:",
    ["Trust the internal network, verify monthly, maximum privilege", "Verify explicitly, least privilege, assume breach", "Encrypt everything, patch weekly, audit yearly", "Perimeter only, implicit trust inside"], 1,
    "Verify explicitly with all signals, just-in-time least privilege, and assume breach (minimise blast radius)."),
  q("az900-q22", "az-900", "architecture-services", "Which load-balancing service is a global Layer-7 entry point with CDN and WAF?",
    ["Azure Load Balancer", "Traffic Manager only", "Azure Front Door", "VPN Gateway"], 2,
    "Front Door routes at Microsoft's edge globally with caching and WAF; Load Balancer is regional Layer 4."),
  q("az900-q23", "az-900", "architecture-services", "Azure Cosmos DB is best described as:",
    ["A file share service", "A globally distributed NoSQL database with single-digit-millisecond reads", "A virtual network", "A message queue"], 1,
    "Cosmos DB: globally distributed NoSQL (and PostgreSQL) database with very low latency and multi-region writes."),
  q("az900-q24", "az-900", "architecture-services", "A private endpoint for a storage account provides:",
    ["A public IP address", "A private IP from your VNet via Private Link, optionally disabling public access", "A faster public URL", "A separate storage account"], 1,
    "Private endpoints put a private NIC/IP from your VNet in front of the service; traffic stays on the Microsoft network."),

  // ---- AZ-900 · Domain 3: Management & Governance ----
  q("az900-q25", "az-900", "management-governance", "Which tool estimates Azure cost before you deploy resources?",
    ["Azure Advisor", "Azure pricing calculator", "Resource locks", "Azure Service Health"], 1,
    "The pricing calculator estimates monthly cost for chosen services/options before anything is created. It creates nothing."),
  q("az900-q26", "az-900", "management-governance", "Resource tags are:",
    ["Inherited automatically by child scopes", "Name-value pairs for cost reporting and management; not inherited by default", "A security boundary", "Billing invoices"], 1,
    "Tags (env=prod, costCenter=1234) organise reporting/automation. They are metadata — not inherited, not a security control."),
  q("az900-q27", "az-900", "management-governance", "Azure Policy primarily:",
    ["Assigns who can sign in", "Evaluates resources against rules and can audit, deny or remediate", "Backs up virtual machines", "Routes network traffic"], 1,
    "Policy enforces organisational rules (e.g. allowed regions) at any scope; RBAC is who-can-do-what — different jobs."),
  q("az900-q28", "az-900", "management-governance", "A CanNotDelete resource lock:",
    ["Blocks all changes and deletions", "Allows changes but blocks deletion — even for Owners", "Only applies to administrators", "Encrypts the resource"], 1,
    "CanNotDelete permits modification but prevents accidental deletion, for everyone until removed. ReadOnly blocks both."),
  q("az900-q29", "az-900", "management-governance", "Azure Resource Manager (ARM) is:",
    ["Only the portal", "The deployment/management service every request goes through; templates describe desired state", "A monitoring agent", "A billing tier"], 1,
    "Portal, CLI, PowerShell, SDKs and templates all go through ARM; Bicep compiles to ARM templates."),
  q("az900-q30", "az-900", "management-governance", "Which scenario belongs in Azure Cloud Shell?",
    ["Installing Windows updates", "Running az or PowerShell cmdlets in a browser shell that is already signed in", "Buying a domain name", "Creating a physical datacenter"], 1,
    "Cloud Shell: browser-based Bash/PowerShell with Azure CLI and PowerShell preinstalled and signed in."),
  q("az900-q31", "az-900", "management-governance", "Azure Advisor recommendations are grouped into:",
    ["Cost, Security, Reliability, Performance, Operational Excellence", "Compute, Storage, Network, Identity, AI", "Preview, GA, Deprecated", "East, West, Central"], 0,
    "Advisor's five categories: Reliability, Security, Performance, Operational Excellence and Cost."),
  q("az900-q32", "az-900", "management-governance", "Service Health differs from Azure Status because Service Health:",
    ["Is public marketing", "Shows incidents, planned maintenance and advisories affecting YOUR subscriptions/regions", "Monitors one VM's CPU", "Bills your subscription"], 1,
    "Status = global public view; Service Health = personalised to your services; Resource Health = one resource."),
  q("az900-q33", "az-900", "management-governance", "You forgot to stop a large VM on Friday night. The bill keeps growing because:",
    ["Stopped VMs are free", "A running (even idle) VM is metered while it exists; deallocate to stop compute charges", "Azure charges only on weekdays", "Tags stop billing"], 1,
    "Consumption billing meters provisioned resources by time — deallocate (not just stop) to end compute charges."),
  q("az900-q34", "az-900", "management-governance", "Infrastructure as code on Azure most commonly means:",
    ["Clicking through the portal slower", "Declarative files (Bicep/ARM/Terraform) versioned in Git and deployed repeatably", "Writing VM guest scripts only", "Disabling the portal"], 1,
    "IaC describes end state in files — reviewable, repeatable, consistent environments."),
  q("az900-q35", "az-900", "management-governance", "Budgets and alerts in Cost Management help you:",
    ["Deploy resources faster", "Forecast, limit and get warned before overspending", "Replace Azure Policy", "Encrypt storage"], 1,
    "Cost Management: analysis to see spend, budgets to set limits, alerts before you overspend."),
  q("az900-q36", "az-900", "management-governance", "A Reader role assignment at subscription scope means the principal can:",
    ["Delete anything in the subscription", "View resources and configuration, inheriting to child scopes", "Only read one named VM", "Change billing settings"], 1,
    "Reader is view-only at that scope and inherits downward — RBAC assignments combine principal + role + scope."),

  // ---- AI-901 starter bank ----
  q("ai901-q01", "ai-901", "ai-concepts", "Which AI type generates new content such as text or images from prompts?",
    ["Discriminative AI only", "Generative AI", "Rule-based automation", "Traditional BI reporting"], 1,
    "Generative AI creates new content (text, images, code) rather than only classifying existing data."),
  q("ai901-q02", "ai-901", "ai-concepts", "A large language model token is best described as:",
    ["A user account", "A chunk of text the model processes; usage is often metered in tokens", "A network packet", "A storage tier"], 1,
    "Tokens are sub-word text units models read/write; context windows and costs are measured in tokens."),
  q("ai901-q03", "ai-901", "ai-concepts", "Which capability lets an LLM application ground answers in your documents?",
    ["Fine-tuning only", "Retrieval Augmented Generation (RAG)", "Bigger prompts only", "Rule-based routing"], 1,
    "RAG retrieves relevant chunks from your data at query time and grounds the model's answer in them."),
  q("ai901-q04", "ai-901", "foundry-responsible-ai", "Microsoft Foundry is primarily:",
    ["A laptop model", "Azure's platform for building, deploying and governing AI apps and agents", "A network switch", "A SQL edition"], 1,
    "Foundry (formerly Azure AI Studio) is the unified platform for model catalog, deployment, agents and governance."),
  q("ai901-q05", "ai-901", "foundry-responsible-ai", "Deploying a foundation model in Foundry typically involves:",
    ["Buying a GPU laptop", "Choosing a model and deployment (SKU/region), then consuming via API endpoint and key", "Writing the model weights yourself", "Installing on-premises only"], 1,
    "Managed deployments expose a model endpoint + key over Azure APIs; you consume, Microsoft hosts."),
  q("ai901-q06", "ai-901", "foundry-responsible-ai", "Content filtering in an Azure AI deployment helps:",
    ["Reduce token price", "Block/flag harmful or disallowed output categories per policy", "Speed up the network", "Replace access control"], 1,
    "Responsible-AI content filters screen prompts/outputs for harm categories — layered with identity/access controls."),
  q("ai901-q07", "ai-901", "ai-concepts", "Computer vision differs from generative text models because it:",
    ["Only writes essays", "Derives information from images (classification, OCR, detection)", "Has no outputs", "Runs only offline"], 1,
    "Vision services analyse images: tags, OCR text extraction, object detection and image description."),
  q("ai901-q08", "ai-901", "foundry-responsible-ai", "Evaluating an AI app before release should include:",
    ["Only checking that it starts", "Quality/safety evaluation (groundedness, relevance, harm) plus monitoring after deploy", "Disabling logs", "Maximum temperature always"], 1,
    "Foundry evaluation tooling scores quality and safety; production apps keep monitoring, logging and iteration loops."),
];

const AZ = "az-900";
const D1 = "cloud-concepts";
const D2 = "architecture-services";
const D3 = "management-governance";

function lesson(
  id: string, domainId: string, title: string, thirtySecond: string,
  explanation: string, examTip: string, handsOn: Lesson["handsOn"], quizIds: string[],
): Lesson {
  return { id, domainId, title, thirtySecond, explanation, examTip, handsOn, quizIds };
}

export const TRACKS: Track[] = [
  {
    id: AZ,
    code: "AZ-900",
    title: "Microsoft Azure Fundamentals",
    subtitle: "Cloud concepts, architecture & services, management and governance — the usual first step into Azure.",
    passScore: 700,
    domains: [
      { id: D1, title: "Describe cloud concepts", weight: "25–30%", lessonIds: ["cloud-computing", "cloud-models", "service-models", "shared-responsibility"] },
      { id: D2, title: "Describe Azure architecture and services", weight: "35–40%", lessonIds: ["regions-zones", "compute-types", "storage-redundancy", "identity-access"] },
      { id: D3, title: "Describe Azure management and governance", weight: "30–35%", lessonIds: ["cost-management", "governance-tools", "management-tools", "deployment-monitoring"] },
    ],
    lessons: [
      lesson("cloud-computing", D1, "What is cloud computing?",
        "Cloud computing is renting computing services over the internet, on demand — you pay for what you use instead of buying and running your own hardware.",
        "Think of electricity: you don't own a power station, you plug in, use what you need (a party lights every lamp), and the meter runs. Cloud is that idea for computers: capacity in minutes, scale up for exam day, give it back after.\n\nThe essentials behind it: on-demand self-service (provision yourself in minutes), broad network access, resource pooling (provider shares huge hardware pools, logically isolated), rapid elasticity (capacity follows demand), and measured service (metered, billed by use).",
        "If a question says 'pay only for what you use' or 'no up-front cost', think consumption-based model and OpEx — they love benefit-in-plain-words questions.",
        { text: "Open the Floci labs view and run the environment check, then create and delete a storage bucket with the AWS CLI against the local emulator (aws-s3 lab, step 1–2). Notice: no account, minutes to first resource, delete = stop paying." },
        ["az900-q01", "az900-q02", "az900-q03"]),
      lesson("cloud-models", D1, "Public, private and hybrid cloud",
        "Public cloud is shared rented infrastructure; private cloud is dedicated to one organisation; hybrid connects the two so workloads run where they fit best.",
        "Public cloud (Azure): you rent from a provider's shared pools — zero hardware to buy, capacity in minutes, multi-tenancy with logical isolation.\n\nPrivate cloud: cloud-style self-service on dedicated hardware for one organisation — maximum control, maximum cost; compliance drivers usually justify it.\n\nHybrid: keep some systems on-premises and connect them (for example with Azure Arc managing both sides). Multi-cloud means using several public providers at once.",
        "Exam phrasing 'dedicated to a single organisation' = private cloud, even when a provider hosts it. 'Exists in both worlds' = hybrid.",
        { text: "In online coding (GuruDrona · Online coding), run a 5-line script printing one public-cloud, one private-cloud and one hybrid scenario and which model fits each. Then open the Floci labs environment card and note which model a local emulator is." },
        ["az900-q05", "az900-q11", "az900-q12"]),
      lesson("service-models", D1, "IaaS, PaaS and SaaS",
        "IaaS rents you raw infrastructure (you manage the OS up). PaaS rents a managed platform (you bring code and data). SaaS rents finished software (you just sign in and use it).",
        "IaaS — Azure VMs: provider runs building, power, hardware; you patch the OS and everything above. Maximum control, maximum responsibility.\n\nPaaS — Azure App Service, Azure SQL: provider manages OS, runtime, middleware and patching; you deploy code/data. Less control, far less undifferentiated work.\n\nSaaS — Microsoft 365: provider runs everything; you manage data, users and access settings. Control decreases as management effort decreases — that trade-off is the exam's favourite axis.",
        "Keyword 'you manage the operating system' → IaaS. 'You just sign in' → SaaS. Shared responsibility shifts with each model.",
        { text: "Compare hands-on: deploy the storage lab with the AWS CLI (IaaS-flavoured control), then run any snippet in Online coding (PaaS-flavoured: runtime managed for you, you bring code). Note what you did NOT have to manage in each." },
        ["az900-q06", "az900-q07", "az900-q10"]),
      lesson("shared-responsibility", D1, "Shared responsibility model",
        "The provider is always responsible for the physical datacenter, hosts and network. You are always responsible for your data, devices, accounts and identities. Everything between shifts by service model.",
        "On-premises: you own everything. IaaS: provider takes hardware/host/network; you take guest OS, network config, identity and data. PaaS: provider also takes OS/runtime/patching. SaaS: provider runs the app itself; you still own data, user accounts and access decisions.\n\nThe exam tests the boundary cases: patching a VM's OS (customer, IaaS) vs patching the platform under App Service (provider, PaaS); securing accounts/data (always customer).",
        "'Who patches…?' is the classic discriminator. Physical security is never the customer's in any cloud model.",
        { text: "Write two lines: one thing the Floci emulator provider (your laptop) handles for your lab bucket, one thing you handled. That split IS the shared responsibility model in miniature." },
        ["az900-q04", "az900-q07", "az900-q08"]),
      lesson("regions-zones", D2, "Regions, availability zones and datacenters",
        "A region is a set of datacenters in a geography. Availability zones are physically separate locations inside a region. You choose regions and zones — never individual datacenters.",
        "Regions (West Europe, Southeast Asia) group 1+ datacenters on a low-latency network. Region pairs (same geography) support disaster recovery. Sovereign regions (Azure Government, 21Vianet) isolate for legal/compliance needs.\n\nAvailability zones: separate datacenters with independent power, cooling and networking; zone-paired regions have at least three. Spread across zones and one datacenter failure doesn't take your app down. Datacenters themselves are never selectable — zones/regions abstract them.",
        "'Survives a whole datacenter failure' → availability zones. 'Disaster recovery to another geography' → region pairs.",
        { text: "In the Floci labs, note the single local endpoint behaving like one region. Prompt for the agent: 'Explain zones vs regions to me with the exam traps' — or run the aws-sqs lab queue across the same endpoint and discuss what a zone failure would mean." },
        ["az900-q14", "az900-q13", "az900-q24"]),
      lesson("compute-types", D2, "Compute types: VMs, containers, functions",
        "VMs virtualise hardware (full OS control). Containers package app + dependencies and start in seconds. Functions run event-driven code with no servers to manage, billed per execution.",
        "Virtual machines (IaaS): pick OS image + size; you manage OS and patches. Right for lift-and-shift and full control.\n\nContainers: ACI runs one container in seconds with no cluster; Container Apps runs microservices serverless (scale to zero); AKS is managed Kubernetes for many containers with orchestration control.\n\nFunctions (serverless): small code pieces triggered by HTTP/timers/queues/files; provider scales automatically, consumption billing. App Service (PaaS) is the managed web-hosting middle ground.",
        "Must control the OS → VM. No servers, event-driven → Functions. Many containers with orchestration → AKS. One container, no cluster → ACI.",
        { text: "Run the online-coding runner with a JavaScript snippet (managed runtime), then the Floci S3 lab with the AWS CLI (you manage more). Contrast what each environment managed for you." },
        ["az900-q15", "az900-q22", "az900-q23"]),
      lesson("storage-redundancy", D2, "Storage services and redundancy",
        "Blob is object storage for files/apps; Files is the shared drive; Queues/Tables are messaging/data inside the storage account; disks attach to VMs. Redundancy decides how many copies exist, and where.",
        "Access tiers trade storage cost vs access cost: Hot (frequent), Cool (30+ days), Cold (90+ days), Archive (180+ days, offline — rehydrate before reading).\n\nRedundancy: LRS = 3 copies, one datacenter. ZRS = 3 copies across 3 zones. GRS = ZRS/LRS locally plus 3 copies in the paired secondary region. GZRS combines zones + secondary region. RA- variants allow read access to the secondary.\n\nMoving data: AzCopy (CLI), Storage Explorer (GUI, uses AzCopy), Azure File Sync (sync file servers), Azure Migrate/Data Box for bulk migration.",
        "Name rules are an exam favourite: storage account names are globally unique, 3–24 lowercase letters/numbers.",
        { text: "Do the aws-s3 Floci lab (create, upload, list, delete) and the azure-blob lab. Then answer: which redundancy option would each map to, and what failure does each survive?", flociLabId: "aws-s3" },
        ["az900-q16", "az900-q17", "az900-q18"]),
      lesson("identity-access", D2, "Identity, access and security",
        "Entra ID signs users in (SSO, MFA, passwordless) and Conditional Access decides access from signals. RBAC answers who-can-do-what via principal + role + scope.",
        "Authentication proves who you are: SSO (one sign-in, many apps), MFA (something you know/have/are), passwordless (Authenticator, passkeys, Windows Hello). External identities (B2B guests, customer CIAM) extend sign-in beyond your org.\n\nConditional Access: if-this-then-that sign-in policies (require MFA outside office, block risky devices).\n\nRBAC: assignment = principal + role definition (Owner/Contributor/Reader…) + scope, inherited downward. Zero Trust: verify explicitly, least privilege, assume breach. Defence in depth layers physical → identity → perimeter → network → compute → app → data.",
        "RBAC ≠ Azure Policy: RBAC is who can do what; Policy is what resources/settings are allowed, whoever creates them.",
        { text: "Prompt the teacher agent (new session): 'Teach me RBAC scopes with a scenario, then quiz me.' Meanwhile open the azure-rg Floci lab steps to see identity concepts applied to a resource group." },
        ["az900-q19", "az900-q20", "az900-q21"]),
      lesson("cost-management", D3, "Cost management, pricing and tags",
        "Azure bills by consumption. Estimate before with the pricing calculator; control after with Cost Management (analysis, budgets, alerts); tags make spend attributable per team/app/env.",
        "Cost drivers: resource type/size/tier/redundancy, consumption (amount × time), region pricing differences, outbound data transfer, marketplace purchases, and forgotten running resources (the classic weekend VM).\n\nPricing models: pay-as-you-go (flexible), reservations/savings plans (1–3 yr commitment discounts), Spot (deep discount, evictable), Hybrid Benefit (reuse licences).\n\nTags are name-value metadata (env=prod, costCenter=1234) — not inherited by default, and not a security boundary, but the backbone of chargeback reporting.",
        "Stopped ≠ deallocated for VMs: only deallocate ends compute billing. Stopped (via portal) can still charge storage/network — deallocated is the money-saver.",
        { text: "In the Floci aws-s3 lab, create then delete resources and watch nothing bill you — then deliberately leave the bucket and discuss with the agent what a real forgotten VM would cost over a weekend." },
        ["az900-q25", "az900-q26", "az900-q33"]),
      lesson("governance-tools", D3, "Governance: Policy, locks, Purview",
        "Azure Policy audits/denies/remediates resources against your standards. Resource locks stop accidental deletion or changes — even for Owners. Purview governs your data estate.",
        "Policy: assign rules/initiatives at management-group, subscription, RG or resource scope; effects include audit, deny, modify and deploy-if-not-exists. Compliance dashboard shows state.\n\nLocks: CanNotDelete (change allowed, delete blocked) and ReadOnly (both blocked), inherited by children, applied to everyone until removed.\n\nPurview: discover, classify and map data across on-premises, multi-cloud and SaaS; lineage and sensitive-data protection.",
        "Policy ≠ RBAC ≠ locks: policy = allowed settings; RBAC = who; locks = no delete/change, even for owners.",
        { text: "Run the azure-rg Floci lab (resource group create/list/delete). Then ask the agent: 'Which of Policy/RBAC/locks would stop an Owner deleting this group, and which would stop creating a VM in the wrong region?'" },
        ["az900-q27", "az900-q28", "az900-q36"]),
      lesson("management-tools", D3, "Portal, CLI, ARM and IaC",
        "Manage Azure through the portal (GUI), Azure CLI/PowerShell (scripts), Cloud Shell (browser shell, already signed in), or IaC files (Bicep/ARM/Terraform) that ARM deploys repeatably.",
        "Every management request — portal, CLI, SDK, template — goes through Azure Resource Manager, which authenticates, authorises and applies it. ARM templates are declarative JSON; Bicep is the simpler language that compiles to them.\n\nIaC benefits: version-controlled, reviewable, repeatable environments. Azure Arc extends ARM management to servers/Kubernetes/data services outside Azure (on-premises, other clouds) so they appear as resources with tags, policy and RBAC.",
        "'Already signed in, in the browser' → Cloud Shell. 'Describe end state in files' → IaC/ARM/Bicep.",
        { text: "From the OpenCode bridge (when command running is enabled) or your terminal, run `az group create -n rg-learn -l westeurope` against the Azure Floci lab pattern from the azure-rg lab steps and compare with the portal-style clicks." },
        ["az900-q29", "az900-q30", "az900-q34"]),
      lesson("deployment-monitoring", D3, "Monitoring, Advisor and health",
        "Azure Monitor collects metrics/logs and raises alerts; Log Analytics queries with KQL; Advisor recommends; Service Health tells you about *your* Azure incidents.",
        "Monitor: metrics + logs (Log Analytics/KQL), alerts/automation, Application Insights for app performance/failures.\n\nAdvisor: personalised recommendations across Reliability, Security, Performance, Operational Excellence and Cost — many one-click fixes.\n\nHealth stack: Azure Status (public global view) vs Service Health (incidents/maintenance affecting your subscriptions/regions) vs Resource Health (one resource). SLA = formal uptime commitment (99.9% etc.) with service credits if missed; previews carry no SLA, GA does.",
        "Personalised incident view → Service Health. One sick VM → Resource Health. Best-practice recommendations → Advisor.",
        { text: "Prompt the agent: 'Quiz me: which tool for each scenario — CPU alert fires, Advisor cost tip, subscription incident notice?' Then check the Floci labs environment card (your local 'health' view)." },
        ["az900-q31", "az900-q32", "az900-q35"]),
    ],
  },
  {
    id: "ai-901",
    code: "AI-901",
    title: "Azure AI Fundamentals",
    subtitle: "AI concepts and Microsoft Foundry essentials. Lessons are agent-taught: open the track, pick a topic, and learn it with the five-step flow in a GuruDrona session.",
    passScore: 700,
    domains: [
      { id: "ai-concepts", title: "AI concepts", lessonIds: [] },
      { id: "foundry-and-responsible-ai", title: "Microsoft Foundry & responsible AI", lessonIds: [] },
    ],
    lessons: [],
    objectives: [
      "AI workloads and considerations: machine learning, generative AI, computer vision, NLP, document intelligence",
      "Tokens, prompts, playgrounds and model deployment basics",
      "Microsoft Foundry: model catalog, deployments, endpoints and keys",
      "Building with Foundry SDKs: chat completions, embeddings, RAG grounding",
      "Responsible AI: content filters, evaluation, monitoring, human oversight",
      "Cost, security and governance for AI apps (identity, network, quotas)",
    ],
  },
];

export function trackById(id: string): Track | undefined {
  return TRACKS.find((t) => t.id === id);
}

export function lessonById(trackId: string, lessonId: string): Lesson | undefined {
  return trackById(trackId)?.lessons.find((l) => l.id === lessonId);
}

export function questionsForTrack(trackId: string): Question[] {
  return QUESTIONS.filter((q) => q.trackId === trackId);
}

export const GLOSSARY: GlossaryTerm[] = [
  { term: "Region", short: "A geographical area containing one or more datacenters connected by a low-latency network.", clue: "You pick me, never a single building; pairs of me back each other up for recovery." },
  { term: "Availability Zone", short: "Physically separate datacenters within a region, with independent power, cooling and networking.", clue: "Spread across me and one whole building can fail without taking you down." },
  { term: "Resource Group", short: "A logical container that holds related resources to manage and delete together.", clue: "Every resource lives in exactly one of me, and I cannot be nested." },
  { term: "Subscription", short: "The unit linking an Azure account to billing; a billing and access boundary.", clue: "I am both a billing boundary and an access-control boundary." },
  { term: "Management Group", short: "A container organising multiple subscriptions so governance applies once and inherits down.", clue: "Apply policy and RBAC to many subscriptions at once through me." },
  { term: "Virtual Machine", short: "An IaaS computer in the cloud: you choose image and size, you manage the OS.", clue: "Full operating-system control; deallocate me to stop compute charges." },
  { term: "App Service", short: "Fully managed PaaS for hosting web apps and APIs; you bring code, Microsoft runs the platform.", clue: "Deploy slots and autoscale are my party tricks." },
  { term: "Azure Functions", short: "Serverless code that runs on events and scales to zero between them.", clue: "I wake on a trigger, run, sleep, and bill per execution." },
  { term: "Blob Storage", short: "Object storage for unstructured data: images, videos, backups, logs — with Hot/Cool/Cold/Archive tiers.", clue: "Store massive amounts of unstructured data; my Archive tier is offline until rehydrated." },
  { term: "Azure Files", short: "Fully managed SMB/NFS file shares many machines can mount at once.", clue: "I am the network drive in the cloud." },
  { term: "Managed Disk", short: "Block-level storage volume attached to a virtual machine.", clue: "I am a VM's hard drive, managed by Azure." },
  { term: "Virtual Network", short: "Your private network in Azure: address space divided into subnets.", clue: "My subnets isolate web front ends from databases." },
  { term: "Network Security Group", short: "Allow/deny firewall rules by source, destination, port and protocol, evaluated in priority order.", clue: "Free rules on a subnet or NIC; priority order decides." },
  { term: "Microsoft Entra ID", short: "Cloud identity service: sign-in, SSO, MFA, Conditional Access and app management.", clue: "Formerly Azure AD; I decide who gets in and under what conditions." },
  { term: "RBAC", short: "Role-based access control: principal + role definition + scope, inherited downward.", clue: "Who can do what, where — Reader, Contributor, Owner." },
  { term: "Azure Policy", short: "Rules that evaluate resources for compliance and can audit, deny, modify or deploy settings.", clue: "I govern what settings are allowed, whoever created the resource." },
  { term: "Resource Lock", short: "CanNotDelete or ReadOnly lock preventing deletion/changes, even for Owners, until removed.", clue: "Even an Owner cannot delete me while I am on." },
  { term: "Azure Monitor", short: "Collects metrics and logs, queries with KQL, and raises alerts/automation.", clue: "My alerts fire when CPU crosses your threshold." },
  { term: "Azure Advisor", short: "Personalised recommendations across reliability, security, performance, operational excellence and cost.", clue: "Free best-practice tips, many fixable in one click." },
  { term: "IaC / Bicep", short: "Infrastructure as code: declarative files (Bicep compiles to ARM templates) deployed repeatably through ARM.", clue: "Describe the end state in files; deploy the same thing twice, get the same thing." },
  { term: "Elasticity", short: "Automatically adding/removing resources in real time as demand changes.", clue: "Scalability made automatic — capacity tracks demand." },
  { term: "Serverless", short: "Running code without managing servers; the provider allocates per event and bills per execution.", clue: "No servers to patch; scale to zero when idle." },
  { term: "Token", short: "A chunk of text a language model processes; context and cost are metered in tokens.", clue: "Models read and charge by me, in chunks smaller than words." },
  { term: "RAG", short: "Retrieval Augmented Generation: grounding model answers in retrieved chunks of your data.", clue: "Fetch the right paragraphs first, then let the model answer from them." },
];

export interface SortRound {
  id: string;
  title: string;
  buckets: string[];
  items: Array<{ label: string; bucket: string }>;
}

export const SORT_ROUNDS: SortRound[] = [
  {
    id: "service-models",
    title: "Who manages what? (IaaS · PaaS · SaaS)",
    buckets: ["IaaS", "PaaS", "SaaS"],
    items: [
      { label: "Azure Virtual Machines", bucket: "IaaS" },
      { label: "You patch the guest OS", bucket: "IaaS" },
      { label: "App Service runs your code", bucket: "PaaS" },
      { label: "Provider patches the runtime", bucket: "PaaS" },
      { label: "Microsoft 365 email", bucket: "SaaS" },
      { label: "You manage users and data only", bucket: "SaaS" },
    ],
  },
  {
    id: "cloud-services",
    title: "Which Azure service? (Compute · Storage · Networking · Identity)",
    buckets: ["Compute", "Storage", "Networking", "Identity"],
    items: [
      { label: "Azure Functions", bucket: "Compute" },
      { label: "Blob Storage", bucket: "Storage" },
      { label: "Virtual Network", bucket: "Networking" },
      { label: "Microsoft Entra ID", bucket: "Identity" },
      { label: "Container Apps", bucket: "Compute" },
      { label: "Azure Files", bucket: "Storage" },
      { label: "Network Security Group", bucket: "Networking" },
      { label: "Conditional Access", bucket: "Identity" },
    ],
  },
  {
    id: "governance",
    title: "Governance tools (Who · Policy · Lock)",
    buckets: ["RBAC (who)", "Azure Policy (allowed settings)", "Resource locks (no delete/change)"],
    items: [
      { label: "Reader role on a resource group", bucket: "RBAC (who)" },
      { label: "Deny VMs outside Europe", bucket: "Azure Policy (allowed settings)" },
      { label: "CanNotDelete on production storage", bucket: "Resource locks (no delete/change)" },
      { label: "Contributor assignment at subscription scope", bucket: "RBAC (who)" },
      { label: "Audit resources missing tags", bucket: "Azure Policy (allowed settings)" },
      { label: "ReadOnly during an audit freeze", bucket: "Resource locks (no delete/change)" },
    ],
  },
];
