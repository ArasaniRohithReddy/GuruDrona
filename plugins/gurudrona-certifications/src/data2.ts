import type { Question } from "./contract.ts";

/** Extended bank + reference content. All original GuruDrona material. */

function q(
  id: string, trackId: string, domainId: string, prompt: string,
  options: string[], answer: number | number[], explanation: string,
  kind?: Question["kind"], blanks?: string[][],
): Question {
  return { id, trackId, domainId, prompt, options, answer, explanation, kind, blanks };
}

export const EXTRA_QUESTIONS: Question[] = [
  q("az900-q37", "az-900", "cloud-concepts", "Select TWO statements that are true about the consumption-based model.",
    ["You pay only for resources you actually use, measured by time or quantity", "You must sign a hardware purchase contract first", "Deleting a resource stops its charges", "Idle capacity is always free"], [0, 2],
    "Consumption pricing: metered by use, and removing resources stops their charges. No up-front purchase is required.", "multi"),
  q("az900-q38", "az-900", "cloud-concepts", "Which TWO are NOT cloud characteristics but common on-premises traits?",
    ["On-demand self-service", "Buying hardware up front with weeks of lead time", "Broad network access", "Capacity fixed until you buy more hardware"], [1, 3],
    "Weeks-long procurement and fixed capacity are on-premises traits; self-service and network access are cloud essentials.", "multi"),
  q("az900-q39", "az-900", "architecture-services", "Put the Azure hierarchy in order from HIGHEST to LOWEST level.",
    ["Resource groups", "Resources", "Subscriptions", "Management groups"], [3, 2, 0, 1],
    "Management groups contain subscriptions, which contain resource groups, which contain resources.", "order"),
  q("az900-q40", "az-900", "architecture-services", "Put these storage tiers in order from most frequently accessed to rarely accessed.",
    ["Archive", "Hot", "Cold", "Cool"], [1, 3, 2, 0],
    "Hot (frequent) → Cool (30+ days) → Cold (90+ days) → Archive (180+ days, offline). Cheaper storage, more expensive access.", "order"),
  q("az900-q41", "az-900", "management-governance", "Complete the sentence: A {{1}} lock allows changes but blocks deletion, while a {{2}} lock blocks both changes and deletion.",
    ["CanNotDelete / ReadOnly", "ReadOnly / CanNotDelete"], [0, 0],
    "CanNotDelete permits edits; ReadOnly refuses changes and deletes — both apply even to Owners until removed.", "dropdown",
    [["CanNotDelete", "ReadOnly"], ["ReadOnly", "CanNotDelete"]]),
  q("az900-q42", "az-900", "management-governance", "Fill in the blanks: Storage redundancy {{1}} keeps three copies in one datacenter; {{2}} spreads three copies across zones.",
    ["LRS / ZRS", "ZRS / LRS"], [0, 0],
    "LRS = one datacenter; ZRS = three copies across three availability zones in the primary region.", "dropdown",
    [["LRS", "ZRS"], ["ZRS", "LRS"]]),
  q("az900-q43", "az-900", "cloud-concepts", "A retailer expects 15x traffic for a three-day sale, then near-zero. Their own servers crashed last year. Best approach?",
    ["Buy peak-capacity servers and keep them all year", "Host in the cloud and scale out for the sale, then scale back in", "Ask customers to shop at different times", "Add one very large server"], 1,
    "Elasticity + consumption pricing: scale out for the spike, scale in after, pay mainly for what was used."),
  q("az900-q44", "az-900", "cloud-concepts", "Multi-tenancy in public cloud means:",
    ["One customer per server, always", "Many isolated customers share provider infrastructure", "Customers share one tenant account", "No isolation between customers"], 1,
    "Provider pools are shared across customers with logical isolation — the economic engine of public cloud."),
  q("az900-q45", "az-900", "architecture-services", "Which service runs containers serverlessly with scaling to zero without managing Kubernetes?",
    ["Azure Container Instances as a cluster", "Azure Container Apps", "Azure Virtual Machines", "Azure DNS"], 1,
    "Container Apps is the serverless containers platform (built on Kubernetes, scaling to zero); ACI is single containers in seconds."),
  q("az900-q46", "az-900", "architecture-services", "Peering two VNets lets resources in both communicate:",
    ["Over the public internet with NAT", "Over Microsoft's private backbone using private IPs", "Only via storage accounts", "Only within the same subnet"], 1,
    "VNet peering keeps traffic on Microsoft's network with private addresses, within or across regions (global peering)."),
  q("az900-q47", "az-900", "architecture-services", "Azure Site Recovery and Azure Backup differ because:",
    ["Backup replicates VMs for disaster recovery; Site Recovery stores files", "Site Recovery replicates workloads for DR/failover; Backup protects data for restore", "They are the same service renamed", "Neither works with VMs"], 1,
    "Backup = point-in-time data protection/restore. Site Recovery = ongoing replication + failover of workloads to a secondary region."),
  q("az900-q48", "az-900", "management-governance", "A budget alert fires at 80% of monthly spend. The budget's primary purpose is to:",
    ["Deploy resources automatically", "Warn (and optionally automate action) before overspend", "Replace Cost Management analysis", "Encrypt disks"], 1,
    "Budgets set spend limits with forecast/actual alerts; cost analysis shows where money went."),
  q("az900-q49", "az-900", "management-governance", "Azure Policy assigns a 'deny' effect to a non-compliant deployment. What happens?",
    ["It emails the owner only", "Creation/update is blocked when it would violate the policy", "The resource is deleted", "Nothing until audit"], 1,
    "Deny effects block non-compliant creations/updates; Audit only reports. Policies can also modify/deploy missing settings."),
  q("az900-q50", "az-900", "architecture-services", "Which is a Layer-7 regional load balancer with WAF option?",
    ["Azure Load Balancer", "Application Gateway", "VPN Gateway", "Network Watcher"], 1,
    "Application Gateway works at Layer 7 regionally (URL routing, TLS termination, optional WAF); Load Balancer is Layer 4."),
  q("az900-q51", "az-900", "management-governance", "Log Analytics workspace queries use which language?",
    ["SQL only", "KQL (Kusto Query Language)", "Bicep", "ARM JSON"], 1,
    "Azure Monitor logs are queried with KQL in Log Analytics — great exam-distractor discipline: SQL is for databases."),
  q("az900-q52", "az-900", "cloud-concepts", "Predictability in cloud services mainly comes from:",
    ["Fixed monthly bills", "Autoscale, load balancing and HA giving consistent performance, plus cost tools forecasting spend", "Buying hardware yearly", "Disabling monitoring"], 1,
    "Performance predictability (scale/HA) plus cost predictability (calculator, budgets, cost analysis)."),
  q("az900-q53", "az-900", "architecture-services", "App Service deployment slots are used to:",
    ["Run two copies of the same app for staging/validation and swap into production with no downtime", "Store files", "Replace VNets", "Back up databases"], 0,
    "Slots (staging/production) let you validate a new version privately, then swap warm into production."),
  q("az900-q54", "az-900", "management-governance", "Azure Arc primarily lets you:",
    ["Replace ARM templates", "Manage servers/Kubernetes/data services outside Azure (on-premises, other clouds) as Azure resources", "Host DNS zones", "Run containers only"], 1,
    "Arc projects external resources into ARM so you govern/monitor/secure them with Azure tooling."),
  q("az900-q55", "az-900", "architecture-services", "Defence in depth means:",
    ["One strong firewall only", "Multiple security layers so a breach of one is stopped by the next", "Trusting the internal network", "Patching only yearly"], 1,
    "Layers from physical → identity → perimeter → network → compute → app → data; no single layer is trusted alone."),
  q("az900-q56", "az-900", "management-governance", "An SLA of 99.9% for a service primarily promises:",
    ["Free unlimited usage", "A formal uptime commitment (with service credits if missed)", "Zero maintenance windows", "Dedicated hardware"], 1,
    "SLAs state committed uptime percentages; previews usually carry no SLA, GA services do."),
  q("ai901-q09", "ai-901", "ai-concepts", "Embeddings are used in RAG mainly to:",
    ["Store passwords", "Represent text as vectors so related chunks can be found by similarity search", "Replace the LLM", "Encrypt prompts"], 1,
    "Embedding models turn text into vectors; vector search retrieves semantically similar chunks to ground answers."),
  q("ai901-q10", "ai-901", "foundry-responsible-ai", "A content filter in an Azure AI deployment primarily:",
    ["Lowers token price", "Screens prompts/outputs for harm categories according to policy", "Replaces RBAC", "Deploys the model"], 1,
    "Content Safety filters detect/block harmful categories — layered with identity and evaluation, not instead of them."),
  q("ai901-q11", "ai-901", "ai-concepts", "Speech-to-text and text-to-speech in Foundry Tools are examples of:",
    ["Infrastructure as code", "Prebuilt AI services you call via API/SDK", "Virtual networks", "Backup vaults"], 1,
    "Foundry Tools offers managed cognitive services (vision, speech, language) consumed via endpoints/SDKs."),
  q("ai901-q12", "ai-901", "foundry-responsible-ai", "Before shipping a generative AI app, evaluation should check:",
    ["Only that the app starts", "Groundedness, relevance and safety with eval data, then monitor in production", "Maximum temperature", "Nothing — models self-evaluate"], 1,
    "Foundry evaluation scores quality/safety pre-release; production keeps tracing, feedback and iteration."),
];

export interface ServiceEntry { name: string; category: string; summary: string; equivalent?: string }

export const SERVICES: ServiceEntry[] = [
  { name: "Azure Virtual Machines", category: "Compute", summary: "On-demand Windows/Linux computers; you choose image and size and manage the OS. The IaaS classic.", equivalent: "AWS EC2 · GCP Compute Engine" },
  { name: "VM Scale Sets", category: "Compute", summary: "Identical VMs that autoscale across fault/update domains or zones for spiky demand.", equivalent: "AWS EC2 Auto Scaling" },
  { name: "App Service", category: "Compute", summary: "Fully managed PaaS web hosting with slots, TLS, autoscale and CI/CD. You bring code; Microsoft runs the platform.", equivalent: "AWS Elastic Beanstalk" },
  { name: "Azure Functions", category: "Compute", summary: "Event-driven serverless code (HTTP, timers, queues, blobs) scaling to zero, billed per execution.", equivalent: "AWS Lambda" },
  { name: "Container Instances", category: "Containers", summary: "Run one container in seconds with no VMs or cluster to manage, billed per second.", equivalent: "AWS Fargate (single-task view)" },
  { name: "Container Apps", category: "Containers", summary: "Serverless microservices on Kubernetes without managing it: HTTP/event autoscale including to zero.", equivalent: "AWS App Runner / ECS on Fargate" },
  { name: "AKS", category: "Containers", summary: "Managed Kubernetes control plane; you run containers on autoscaling node pools across zones.", equivalent: "AWS EKS · GCP GKE" },
  { name: "Blob Storage", category: "Storage", summary: "Object storage for unstructured data at massive scale, with Hot/Cool/Cold/Archive tiers.", equivalent: "AWS S3 · GCP Cloud Storage" },
  { name: "Azure Files", category: "Storage", summary: "Managed SMB/NFS file shares many machines mount at once, optionally synced on-premises.", equivalent: "AWS EFS / FSx" },
  { name: "Managed Disks", category: "Storage", summary: "Block storage volumes for VMs from Standard HDD to Premium SSD and Ultra Disk.", equivalent: "AWS EBS" },
  { name: "Queue Storage", category: "Storage", summary: "Simple message queues inside a storage account for decoupling app parts asynchronously.", equivalent: "AWS SQS" },
  { name: "Azure SQL Database", category: "Databases", summary: "Fully managed SQL Server engine with backups, HA, patching, serverless and Hyperscale options.", equivalent: "AWS RDS for SQL Server" },
  { name: "Cosmos DB", category: "Databases", summary: "Globally distributed NoSQL (and PostgreSQL) database with single-digit-ms reads and multi-region writes.", equivalent: "AWS DynamoDB" },
  { name: "Azure Database for PostgreSQL", category: "Databases", summary: "Managed PostgreSQL (flexible server) with HA, backups and automatic patching. MySQL equivalent exists too.", equivalent: "AWS RDS for PostgreSQL" },
  { name: "Virtual Network (VNet)", category: "Networking", summary: "Your private network in Azure: address space split into subnets, peerable, with DNS and endpoints.", equivalent: "AWS VPC · GCP VPC" },
  { name: "Network Security Group", category: "Networking", summary: "Allow/deny rules by source, destination, port and protocol on subnets/NICs, in priority order.", equivalent: "AWS Security Groups" },
  { name: "Azure Firewall", category: "Networking", summary: "Managed stateful firewall with FQDN filtering, threat intel and central logging, usually in a hub VNet.", equivalent: "AWS Network Firewall" },
  { name: "Load Balancer", category: "Networking", summary: "Layer-4 (TCP/UDP) load balancing across healthy VMs, public or internal, regionally.", equivalent: "AWS Network Load Balancer" },
  { name: "Application Gateway", category: "Networking", summary: "Regional Layer-7 web load balancer: URL routing, TLS termination, optional WAF.", equivalent: "AWS Application Load Balancer" },
  { name: "Azure Front Door", category: "Networking", summary: "Global Layer-7 entry at Microsoft's edge: nearest healthy region routing, caching and WAF.", equivalent: "AWS CloudFront + Global Accelerator" },
  { name: "Microsoft Entra ID", category: "Identity & Security", summary: "Cloud identity: SSO, MFA, passwordless, Conditional Access, B2B guests and app management.", equivalent: "AWS IAM Identity Center / Cognito" },
  { name: "Azure Monitor", category: "Management", summary: "Metrics, logs (Log Analytics/KQL), alerts and Application Insights across resources and apps.", equivalent: "AWS CloudWatch" },
  { name: "Azure Policy", category: "Management", summary: "Rules that audit, deny, modify or deploy settings so resources stay compliant at any scope.", equivalent: "AWS Config + SCP guardrails (conceptual)" },
  { name: "Microsoft Foundry", category: "AI", summary: "Azure's unified platform for model catalog, deployments, agents, evaluation and governance.", equivalent: "AWS Bedrock / SageMaker (partial)" },
];

export interface Comparison {
  id: string;
  title: string;
  leftName: string;
  rightName: string;
  verdict: string;
  rows: Array<{ aspect: string; left: string; right: string }>;
}

export const COMPARISONS: Comparison[] = [
  {
    id: "redundancy", title: "Storage redundancy: LRS vs ZRS vs GRS vs GZRS",
    leftName: "LRS / ZRS", rightName: "GRS / GZRS", verdict: "Choose by failure you must survive: one datacenter (LRS), one zone (ZRS), or a whole region loss (GRS/GZRS).",
    rows: [
      { aspect: "Copies", left: "LRS: 3 in one datacenter · ZRS: 3 across zones", right: "GRS: 3 local + 3 in paired region · GZRS: zones + paired region" },
      { aspect: "Survives", left: "Disk/drive and (ZRS) datacenter failure", right: "Regional disaster (with failover time)" },
      { aspect: "Cost", left: "Cheapest → pricier with zones", right: "Priciest; RA variants add secondary reads" },
    ],
  },
  {
    id: "compute-choice", title: "VM vs App Service vs Functions vs AKS",
    leftName: "VMs / App Service", rightName: "Functions / AKS", verdict: "Control vs convenience: VM (full OS) → App Service (managed web) → Functions (events) → AKS (many containers, full orchestration).",
    rows: [
      { aspect: "You manage", left: "VM: OS+patching · App Service: code+data only", right: "Functions: code only · AKS: containers + cluster config" },
      { aspect: "Scale", left: "VM manual/scale sets · App Service autoscale rules", right: "Functions per-event to zero · AKS cluster autoscaler" },
    ],
  },
  {
    id: "iaas-paas-saas", title: "IaaS vs PaaS vs SaaS",
    leftName: "IaaS", rightName: "PaaS / SaaS", verdict: "As you move right, control drops and management effort drops with it. Exam questions hinge on who patches what.",
    rows: [
      { aspect: "You manage", left: "Guest OS, runtime, app, data, identity", right: "PaaS: app+data · SaaS: data+users/access only" },
      { aspect: "Provider manages", left: "Virtualisation, hosts, physical network", right: "Plus OS/runtime (PaaS) or the whole app (SaaS)" },
    ],
  },
  {
    id: "rbac-policy-locks", title: "RBAC vs Azure Policy vs Resource locks",
    leftName: "RBAC", rightName: "Policy / Locks", verdict: "Who can do what (RBAC) ≠ what settings are allowed (Policy) ≠ nobody deletes/changes this (locks).",
    rows: [
      { aspect: "Question it answers", left: "Can this principal do that here?", right: "Policy: is this resource compliant? · Locks: can anyone delete/change this?" },
      { aspect: "Scope", left: "MG → subscription → RG → resource (inherited)", right: "Policy assigns at scopes; locks sit on subscriptions/RGs/resources and inherit down" },
    ],
  },
  {
    id: "lb-choice", title: "Load Balancer vs App Gateway vs Front Door",
    leftName: "Load Balancer / App Gateway", rightName: "Front Door", verdict: "Layer 4 regional (LB) → Layer 7 regional (App Gateway) → Layer 7 global edge (Front Door).",
    rows: [
      { aspect: "Layer / scope", left: "LB: L4 regional TCP/UDP · App GW: L7 regional HTTP", right: "Front Door: L7 global at Microsoft edge" },
      { aspect: "Extras", left: "App GW: URL routing, TLS termination, optional WAF", right: "Caching + WAF + nearest-healthy-region routing" },
    ],
  },
  {
    id: "tiers", title: "Blob tiers: Hot vs Cool vs Cold vs Archive",
    leftName: "Hot / Cool", rightName: "Cold / Archive", verdict: "Cheaper storage costs more (and slower) to access. Archive is offline: rehydrate before reading (180+ days).",
    rows: [
      { aspect: "Access pattern", left: "Hot: frequent · Cool: monthly (30+ days)", right: "Cold: rare (90+ days) · Archive: almost never (180+ days)" },
      { aspect: "Cost shape", left: "Higher storage, cheap access", right: "Cheap storage, expensive/slow access" },
    ],
  },
  {
    id: "health-tools", title: "Service Health vs Azure Status vs Resource Health",
    leftName: "Azure Status", rightName: "Service Health / Resource Health", verdict: "Public global outages (Status) → incidents affecting you (Service Health) → one resource's health (Resource Health).",
    rows: [
      { aspect: "Audience", left: "Everyone (public page)", right: "Signed-in: your subscriptions/regions · your resource" },
      { aspect: "Alerts", left: "None", right: "Service Health alerts on your affected services" },
    ],
  },
  {
    id: "ha-patterns", title: "Availability Sets vs Zones vs Scale Sets",
    leftName: "Availability Sets", rightName: "Zones / Scale Sets", verdict: "Sets spread across racks in one datacenter; zones spread across datacenters; scale sets autoscale identical VMs (can span zones).",
    rows: [
      { aspect: "Failure survived", left: "Rack hardware failure/update domain (99.95% SLA pair)", right: "Datacenter failure (zones 99.99%) · demand spikes (scale sets)" },
      { aspect: "Scaling", left: "Fixed count you manage", right: "Autoscale rules add/remove instances" },
    ],
  },
];

export interface WhatIfScenario {
  id: string;
  title: string;
  setup: string;
  choices: Array<{ label: string; outcome: string; best?: boolean }>;
  lesson: string;
}

export const WHATIF_SCENARIOS: WhatIfScenario[] = [
  {
    id: "region-down", title: "What happens if an Azure region goes down?",
    setup: "Your app runs in one region, in one availability zone. At 09:00 the region starts failing.",
    choices: [
      { label: "Nothing changes for users", outcome: "Only true if you deployed redundantly. A single-zone footprint goes down with the zone/region." },
      { label: "Users see errors unless you failed over to a paired region", outcome: "Correct shape: zone redundancy survives a datacenter; region pairs + replication/failover survive region loss. Without it, you have downtime.", best: true },
      { label: "Azure automatically moves your billing", outcome: "Billing follows resources; nothing moves workloads for you automatically." },
    ],
    lesson: "Regions pair same-geography partners for disaster recovery; zones protect inside a region. Design for the failure you must survive.",
  },
  {
    id: "traffic-spike", title: "Black Friday traffic spike (15×)",
    setup: "A shop's normal traffic is 100 concurrent users. The sale starts in an hour.",
    choices: [
      { label: "Buy peak servers and keep them all year", outcome: "Works for the sale, wastes money the other 362 days — the CapEx trap." },
      { label: "Scale out on App Service/VMSS autoscale, then scale back in", outcome: "Elasticity in action: capacity follows demand and cost follows capacity. Pay mainly for the spike.", best: true },
      { label: "Ask customers to come back tomorrow", outcome: "Elasticity exists precisely so you don't have to." },
    ],
    lesson: "Elasticity = scalability made automatic. Consumption pricing means scale-in stops the meter.",
  },
  {
    id: "forgot-vm", title: "You forget to stop a VM on Friday",
    setup: "A large VM (needed for a Friday test) stays running all weekend, idle.",
    choices: [
      { label: "Nothing — stopped/idle VMs are free", outcome: "A running VM is metered by time even at 0% CPU. Idle ≠ free." },
      { label: "It bills compute all weekend; deallocate Monday-sized regret", outcome: "Correct: deallocate (not merely stop in some flows) to end compute charges. This is the classic exam cost trap.", best: true },
      { label: "Azure auto-deallocates on Friday", outcome: "No autocorrect for forgotten resources — budgets/alerts warn, they don't clean up by default." },
    ],
    lesson: "Consumption model cuts both ways: pay per use includes paying for what you forgot to release.",
  },
  {
    id: "zone-power", title: "A datacenter loses power (pull the plug)",
    setup: "One availability zone loses power. Your two web servers sit in zones 1 and 2; a third component sits only in zone 1.",
    choices: [
      { label: "Everything keeps running, zones are magic", outcome: "Zone 1's component is down. The servers in zone 2 carry the app only if the design doesn't depend on the zone-1 piece." },
      { label: "Zone-1 resources fail; zone-2 copies keep serving if you replicated", outcome: "Correct: zones have independent power/cooling/network, so redundancy across zones is exactly the survival pattern.", best: true },
      { label: "The whole region fails instantly", outcome: "That's why zones exist — a zone is not a region." },
    ],
    lesson: "Availability zones trade a datacenter failure for continued service — if every critical piece is replicated across zones.",
  },
  {
    id: "hacker-rdp", title: "A hacker tries to RDP into your VM",
    setup: "An internet scanner finds your VM's public IP and tries RDP brute force.",
    choices: [
      { label: "NSG rules decide whether that port is even reachable", outcome: "Correct first line: no NSG allowance for 3389 from the internet → nothing to brute-force. Then MFA/strong auth and Defender insights.", best: true },
      { label: "Public IP means it's safe", outcome: "A public endpoint is reachable by design — controls must restrict it (NSG, Bastion, locked-down access)." },
      { label: "Tags protect the port", outcome: "Tags are metadata for reporting, not a security boundary." },
    ],
    lesson: "Defence in depth: network rules, identity (MFA/Conditional Access), and monitoring — public endpoints earn scrutiny.",
  },
  {
    id: "latency", title: "Users in another continent complain the app is slow",
    setup: "Your app sits in West Europe. Many users are in Southeast Asia.",
    choices: [
      { label: "Bigger VM fixes distance latency", outcome: "Compute size doesn't move the speed of light; distance to users dominates round-trip latency." },
      { label: "Deploy closer regions / Front Door edge routing", outcome: "Correct: add a nearer region (or global entry) so users hit nearby capacity.", best: true },
      { label: "Upgrade the storage tier", outcome: "Latency here is geography, not disk tier." },
    ],
    lesson: "Choose regions near users; Front Door/Traffic Manager route people to the nearest healthy region.",
  },
];

export interface TourStep { target: string; text: string }

export interface PortalTour {
  id: string;
  title: string;
  steps: TourStep[];
}

export const PORTAL_TOURS: PortalTour[] = [
  {
    id: "first-resource-group", title: "Your first resource group (portal)",
    steps: [
      { target: "Search bar", text: "Everything starts with search: type what you need ('resource groups') instead of hunting menus." },
      { target: "Create a resource", text: "Create flows are wizards: basics first (subscription, resource group, region, name), then review + create." },
      { target: "Resource groups", text: "A resource group is a folder for related resources — every resource lives in exactly one, and deleting the group deletes its contents." },
      { target: "Tags", text: "Tags like env=prod or costCenter=1234 make later cost reports splittable. Not inherited — set them deliberately." },
      { target: "Overview", text: "The overview blade gathers essentials, cost and activity. If you can find it here, you can operate it." },
    ],
  },
  {
    id: "vm-and-cost", title: "Launch a VM and save money (portal)",
    steps: [
      { target: "Create a resource", text: "Start from Create: choose Virtual machine, then subscription + resource group." },
      { target: "Basics", text: "Image, size, username and inbound ports live in Basics. Public RDP/SSH ports are a deliberate firewall decision (NSG) — open only what you need." },
      { target: "Review + create", text: "Azure validates templates before deploying; errors here are free to fix, later they cost money." },
      { target: "Cost Management", text: "A running VM meters by the hour even at idle CPU. Visit Cost Management after creation to see your meter start." },
      { target: "Deallocate", text: "Stopping from the OS is not deallocating: deallocate from the portal to end compute charges. That one click is the consumption model." },
    ],
  },
  {
    id: "governance-tour", title: "Governance & security tools tour (portal)",
    steps: [
      { target: "Microsoft Entra ID", text: "Entra ID: users, groups, MFA and Conditional Access — who can sign in, from where, with what proof." },
      { target: "Azure Policy", text: "Policy: which settings are allowed (e.g. only approved regions), audited or denied at any scope." },
      { target: "Defender for Cloud", text: "Defender: secure score plus security recommendations and threat alerts across clouds." },
      { target: "Azure Monitor", text: "Monitor: metrics, logs and alerts — the 'is it healthy?' answer, with KQL for deep queries." },
      { target: "Azure Advisor", text: "Advisor: personalised reliability, security, performance, operational-excellence and cost recommendations." },
    ],
  },
];

export interface Scene {
  id: string;
  title: string;
  icon: "server" | "zone" | "region" | "shield" | "scale" | "network" | "globe" | "lock";
  steps: Array<{ heading: string; text: string }>;
}

export const SCENES: Scene[] = [
  {
    id: "datacenter", title: "Walk through an Azure datacenter", icon: "server",
    steps: [
      { heading: "Perimeter", text: "Fences, gates and layered physical security come first. You never pick a building — datacenters are grouped into zones, zones into regions." },
      { heading: "Power", text: "Utility feed plus generators and UPS keep racks alive through outages. Independent per zone — that's why zones survive a building failure." },
      { heading: "Cooling", text: "Hot and cold aisles move air efficiently. Thermal design is part of reliability, not decoration." },
      { heading: "Network fabric", text: "Top-of-rack switches aggregate into the regional backbone. Private traffic never needs the public internet." },
      { heading: "Hosts", text: "Identical hosts pool capacity; your VMs are carved out isolated slices. Hardware dies; the pool absorbs it." },
    ],
  },
  {
    id: "zones-regions", title: "Zones and regions", icon: "globe",
    steps: [
      { heading: "Datacenter", text: "One physical building full of racks. Azure never lets you select one directly." },
      { heading: "Availability zone", text: "One or more datacenters with independent power, cooling and networking inside a region (usually 3+ zones per region)." },
      { heading: "Region", text: "A geography containing zones, connected by low-latency private networking. You choose regions." },
      { heading: "Region pair", text: "Regions pair within a geography for disaster recovery: platform updates roll to one, then the other; data replicates between them." },
    ],
  },
  {
    id: "elasticity", title: "Scaling up, out and down", icon: "scale",
    steps: [
      { heading: "Scale up (vertical)", text: "Bigger machine: more CPU/RAM, same count. Simple, with a ceiling." },
      { heading: "Scale out (horizontal)", text: "More machines behind a load balancer. Near-limitless; needs stateless design." },
      { heading: "Elasticity", text: "Autoscale rules watch metrics (CPU, queue length) and add/remove instances automatically — capacity tracks demand." },
      { heading: "Scale in", text: "When demand falls, instances drain and delete. The meter follows capacity down." },
    ],
  },
  {
    id: "hierarchy", title: "The management hierarchy", icon: "shield",
    steps: [
      { heading: "Management groups", text: "Top level: organise subscriptions; policy and RBAC set here inherit to everything below." },
      { heading: "Subscriptions", text: "Billing + access boundary. Separate subscriptions separate environments/departments/billing." },
      { heading: "Resource groups", text: "Lifecycle container: deploy, secure and delete related resources together. Not nestable." },
      { heading: "Resources", text: "VMs, storage, databases, networks — each in exactly one resource group." },
    ],
  },
  {
    id: "vnet", title: "Inside a virtual network", icon: "network",
    steps: [
      { heading: "Address space", text: "Your private CIDR range (e.g. 10.0.0.0/16) carved from RFC1918 space." },
      { heading: "Subnets", text: "Web subnet, data subnet… grouping by trust and purpose; NSGs guard each subnet/NIC." },
      { heading: "Peering", text: "Connect VNets (even across regions) over Microsoft's backbone with private IPs — never the public internet." },
      { heading: "Private endpoints", text: "A private NIC/IP from your VNet in front of a PaaS service; public access can be switched off entirely." },
    ],
  },
  {
    id: "identity", title: "Identity checks, end to end", icon: "lock",
    steps: [
      { heading: "Sign-in", text: "SSO into Entra ID once for many apps; passwordless (passkeys/Authenticator) beats passwords." },
      { heading: "MFA challenge", text: "Second proof factor when policy demands it — Conditional Access weighs user, location, device and risk." },
      { heading: "Token issued", text: "Access token + refresh flow; apps call ARM/PaaS with tokens, not passwords." },
      { heading: "RBAC evaluation", text: "ARM evaluates principal + role + scope, inherited downward. Deny by default, allow by assignment." },
    ],
  },
];

export interface InterviewQuestion {
  id: string;
  trackId: string;
  level: "Beginner" | "Intermediate" | "Experienced";
  domainId: string;
  question: string;
  modelAnswer: string;
  followUp: string;
}

export const INTERVIEW: InterviewQuestion[] = [
  { id: "iv-01", trackId: "az-900", level: "Beginner", domainId: "cloud-concepts", question: "In one or two sentences, what is cloud computing?", modelAnswer: "Renting computing services over the internet on demand — you pay for what you use instead of buying and running your own hardware, and capacity scales with demand.", followUp: "Give a real example where renting beats buying." },
  { id: "iv-02", trackId: "az-900", level: "Intermediate", domainId: "cloud-concepts", question: "What makes something truly 'cloud' rather than just a server in someone else's building?", modelAnswer: "The NIST essentials: on-demand self-service, broad network access, resource pooling, rapid elasticity and measured service — provisioned in minutes via portal/API and metered by use.", followUp: "Which of those does a traditional hosting contract lack?" },
  { id: "iv-03", trackId: "az-900", level: "Experienced", domainId: "cloud-concepts", question: "Is cloud always cheaper than on-premises?", modelAnswer: "No. Cloud wins on elasticity and speed, but a large steady workload on owned hardware can be cheaper on-premises; unmanaged cloud spend also grows quietly. Compare TCO, not unit prices.", followUp: "How would you estimate the comparison before migrating?" },
  { id: "iv-04", trackId: "az-900", level: "Beginner", domainId: "architecture-services", question: "Regions, availability zones and datacenters — how do they nest?", modelAnswer: "Datacenters (buildings) group into availability zones (independent power/cooling/network), zones group into a region (a geography). You choose regions/zones, never buildings.", followUp: "How do region pairs help disaster recovery?" },
  { id: "iv-05", trackId: "az-900", level: "Intermediate", domainId: "architecture-services", question: "VM vs App Service vs Functions for a new API — how do you choose?", modelAnswer: "VM when you must control the OS; App Service PaaS when you want managed hosting for a web app/API; Functions for event-driven snippets that scale to zero and bill per execution.", followUp: "When does AKS enter the conversation instead?" },
  { id: "iv-06", trackId: "az-900", level: "Experienced", domainId: "management-governance", question: "RBAC, Azure Policy and resource locks — what does each answer?", modelAnswer: "RBAC: who can do what (principal+role+scope). Policy: which settings are allowed, enforced whoever creates them. Locks: nobody deletes/changes this, even Owners, until removed.", followUp: "A team keeps deleting the production group — which of the three stops it?" },
  { id: "iv-07", trackId: "az-900", level: "Intermediate", domainId: "management-governance", question: "Walk me through stopping a forgotten weekend VM's bill.",
    modelAnswer: "Find it in Cost Management/VM list, deallocate (not just shut down inside the guest OS). Deallocation ends compute charges; disks/public IPs may still cost — delete or right-size those too, and set a budget alert.", followUp: "Which tool tells you which VM burned the money?" },
  { id: "iv-08", trackId: "az-900", level: "Beginner", domainId: "architecture-services", question: "What does storage redundancy actually buy you?",
    modelAnswer: "Copies in more places: LRS survives a disk failure in one datacenter; ZRS survives a datacenter (zone) failure; GRS/GZRS add a paired region for regional disaster recovery.", followUp: "What does RA add on top of GRS?" },
  { id: "iv-09", trackId: "ai-901", level: "Beginner", domainId: "ai-concepts", question: "Generative AI vs traditional machine learning — what's the difference in practice?",
    modelAnswer: "Classic ML learns a fixed mapping from labelled examples (classify, predict). Generative models learn distributions over content and produce new text/images/code from prompts, steered by instructions and context.", followUp: "Where does RAG fit between the two?" },
  { id: "iv-10", trackId: "ai-901", level: "Intermediate", domainId: "foundry-responsible-ai", question: "How do you ground a Foundry chat app in your own documents?",
    modelAnswer: "Index documents into chunks with embeddings (vector search), retrieve the most relevant chunks per question, and pass them as context with instructions to answer from them (RAG) — then evaluate groundedness.", followUp: "How do you know the grounding is working?" },
  { id: "iv-11", trackId: "ai-901", level: "Experienced", domainId: "foundry-responsible-ai", question: "Content filters exist on your deployment. What still remains your responsibility?",
    modelAnswer: "Identity/network restrictions, application-level validation, evaluation of quality and harm on your data, monitoring/logging, and staying within acceptable-use policy. Filters are one layer, not the whole safety story.", followUp: "Name two failure modes filters don't catch." },
  { id: "iv-12", trackId: "az-900", level: "Intermediate", domainId: "cloud-concepts", question: "A school results site crashes every year on results day and idles otherwise. How does cloud help?",
    modelAnswer: "Autoscaling web tier (scale out for results day, back in after), managed database and blob storage for content, consumption billing so peak capacity costs only while used — the textbook elasticity case.", followUp: "What would you watch in Cost Management after the event?" },
];
