import type {
  DetectedProfile,
  ExtensionSettings,
  JobCategory,
  MessageTemplate,
  SearchPreferences,
} from './types';

export const DEFAULT_SEARCH_PREFS: SearchPreferences = {
  employmentType: 'contract',
  timeFilter: '24h',
  workMode: 'any',
  location: '',
  strictHiringPosts: false,
  exactPhrase: false,
  includeContractKeyword: true,
  prefsVersion: 2,
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  provider: 'demo',
  apiKeys: {
    hunter: '',
    apollo: '',
    pdl: '',
  },
  revealPersonalEmails: false,
  jobsApiKey: '',
  sender: {
    name: '',
    title: 'Technical Recruiter',
    company: '',
    contact: '',
  },
};

export const DEFAULT_CATEGORIES: JobCategory[] = [
  {
    id: 'backend',
    name: 'Backend',
    icon: 'server',
    roles: [
      { id: 'java-dev', title: 'Java Developer', icon: 'code' },
      { id: 'java-spring', title: 'Java Spring Boot Developer', icon: 'leaf' },
      { id: 'java-micro', title: 'Java Microservices', icon: 'boxes' },
      { id: 'java-fs', title: 'Full Stack Java Developer', icon: 'laptop' },
      { id: 'java-aws', title: 'Java AWS Developer', icon: 'cloud' },
      { id: 'node-dev', title: 'Node.js Developer', icon: 'hexagon' },
      { id: 'python-be', title: 'Python Backend Developer', icon: 'terminal' },
      { id: 'be-api', title: 'Backend API Developer', icon: 'network' },
      { id: 'golang-dev', title: 'Go / Golang Developer', icon: 'cpu' },
      { id: 'dotnet-dev', title: '.NET Core Developer', icon: 'layers' },
    ],
  },
  {
    id: 'frontend',
    name: 'Frontend',
    icon: 'monitor',
    roles: [
      { id: 'react-dev', title: 'React Developer', icon: 'code' },
      { id: 'nextjs-dev', title: 'Next.js Developer', icon: 'globe' },
      { id: 'angular-dev', title: 'Angular Developer', icon: 'layers' },
      { id: 'vue-dev', title: 'Vue.js Developer', icon: 'layout' },
      { id: 'ts-dev', title: 'TypeScript Developer', icon: 'file-code' },
      { id: 'ui-eng', title: 'UI Engineer', icon: 'palette' },
      { id: 'fs-react', title: 'Full Stack React Developer', icon: 'laptop' },
    ],
  },
  {
    id: 'servicenow',
    name: 'ServiceNow',
    icon: 'settings',
    roles: [
      { id: 'sn-dev', title: 'ServiceNow Developer', icon: 'settings' },
      { id: 'sn-admin', title: 'ServiceNow Administrator', icon: 'wrench' },
      { id: 'sn-arch', title: 'ServiceNow Architect', icon: 'compass' },
      { id: 'sn-itsm', title: 'ServiceNow ITSM Consultant', icon: 'clipboard' },
      { id: 'sn-itom', title: 'ServiceNow ITOM Engineer', icon: 'activity' },
      { id: 'sn-hrsd', title: 'ServiceNow HRSD Developer', icon: 'users' },
    ],
  },
  {
    id: 'vmware-infra',
    name: 'VMware / Infrastructure',
    icon: 'hard-drive',
    roles: [
      { id: 'vmware-eng', title: 'VMware Engineer', icon: 'server' },
      { id: 'infra-arch', title: 'Infrastructure Architect', icon: 'network' },
      { id: 'linux-eng', title: 'Linux Systems Engineer', icon: 'terminal' },
      { id: 'win-admin', title: 'Windows Systems Administrator', icon: 'monitor' },
      { id: 'net-eng', title: 'Network Engineer', icon: 'wifi' },
      { id: 'sre-eng', title: 'Site Reliability Engineer', icon: 'activity' },
    ],
  },
  {
    id: 'data-eng',
    name: 'Data Engineering & Analytics',
    icon: 'database',
    roles: [
      { id: 'data-eng-role', title: 'Data Engineer', icon: 'database' },
      { id: 'databricks-eng', title: 'Databricks Engineer', icon: 'flame' },
      { id: 'snowflake-dev', title: 'Snowflake Developer', icon: 'snowflake' },
      { id: 'pyspark-eng', title: 'PySpark Developer', icon: 'zap' },
      { id: 'etl-dev', title: 'ETL / Informatica Developer', icon: 'git-merge' },
      { id: 'powerbi-dev', title: 'Power BI Developer', icon: 'bar-chart' },
      { id: 'tableau-dev', title: 'Tableau Developer', icon: 'pie-chart' },
      { id: 'analytics-eng', title: 'Analytics Engineer', icon: 'line-chart' },
    ],
  },
  {
    id: 'cloud-devops',
    name: 'Cloud & DevOps',
    icon: 'cloud',
    roles: [
      { id: 'aws-arch', title: 'AWS Solutions Architect', icon: 'cloud' },
      { id: 'azure-eng', title: 'Azure Cloud Engineer', icon: 'cloud' },
      { id: 'gcp-eng', title: 'GCP Cloud Engineer', icon: 'cloud' },
      { id: 'devops-eng', title: 'DevOps Engineer', icon: 'infinity' },
      { id: 'k8s-eng', title: 'Kubernetes Platform Engineer', icon: 'boxes' },
      { id: 'terraform-eng', title: 'Terraform Engineer', icon: 'layers' },
      { id: 'cicd-eng', title: 'CI/CD Engineer', icon: 'git-branch' },
    ],
  },
  {
    id: 'ai-ml',
    name: 'AI, ML & Data Science',
    icon: 'brain',
    roles: [
      { id: 'ml-eng', title: 'Machine Learning Engineer', icon: 'brain' },
      { id: 'genai-eng', title: 'GenAI / LLM Engineer', icon: 'sparkles' },
      { id: 'data-sci', title: 'Data Scientist', icon: 'bar-chart' },
      { id: 'mlops-eng', title: 'MLOps Engineer', icon: 'cpu' },
      { id: 'nlp-eng', title: 'NLP Engineer', icon: 'message-square' },
      { id: 'ai-arch', title: 'AI Solutions Architect', icon: 'compass' },
    ],
  },
  {
    id: 'cybersecurity',
    name: 'Cybersecurity',
    icon: 'shield',
    roles: [
      { id: 'cyber-eng', title: 'Cybersecurity Engineer', icon: 'shield' },
      { id: 'soc-analyst', title: 'SOC Analyst', icon: 'radar' },
      { id: 'cloud-sec', title: 'Cloud Security Architect', icon: 'lock' },
      { id: 'iam-eng', title: 'IAM / Okta Engineer', icon: 'key' },
      { id: 'pentest', title: 'Penetration Tester', icon: 'bug' },
      { id: 'siem-eng', title: 'SIEM / Splunk Engineer', icon: 'activity' },
      { id: 'grc-analyst', title: 'GRC Analyst', icon: 'file-check' },
    ],
  },
  {
    id: 'salesforce',
    name: 'Salesforce & CRM',
    icon: 'cloud-cog',
    roles: [
      { id: 'sf-dev', title: 'Salesforce Developer', icon: 'code' },
      { id: 'sf-admin', title: 'Salesforce Administrator', icon: 'settings' },
      { id: 'sf-arch', title: 'Salesforce Architect', icon: 'compass' },
      { id: 'sf-cpq', title: 'Salesforce CPQ Consultant', icon: 'briefcase' },
      { id: 'sf-lwc', title: 'Salesforce LWC Developer', icon: 'zap' },
      { id: 'd365', title: 'Microsoft Dynamics 365 Consultant', icon: 'layers' },
    ],
  },
  {
    id: 'qa',
    name: 'Testing / QA',
    icon: 'flask-conical',
    roles: [
      { id: 'qa-auto', title: 'QA Automation Engineer', icon: 'flask-conical' },
      { id: 'sdet', title: 'SDET', icon: 'code' },
      { id: 'playwright', title: 'Playwright / Selenium Engineer', icon: 'check-square' },
      { id: 'api-qa', title: 'API Test Engineer', icon: 'network' },
      { id: 'perf-qa', title: 'Performance Test Engineer', icon: 'gauge' },
      { id: 'manual-qa', title: 'Manual QA Analyst', icon: 'clipboard' },
    ],
  },
  {
    id: 'pm',
    name: 'Project / Product Management',
    icon: 'list-checks',
    roles: [
      { id: 'tpm', title: 'Technical Project Manager', icon: 'list-checks' },
      { id: 'prod-mgr', title: 'Product Manager', icon: 'compass' },
      { id: 'scrum', title: 'Scrum Master', icon: 'refresh-cw' },
      { id: 'ba', title: 'Business Analyst', icon: 'file-text' },
      { id: 'prog-mgr', title: 'Program Manager', icon: 'kanban' },
      { id: 'delivery-mgr', title: 'Delivery Manager', icon: 'rocket' },
    ],
  },
];

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: 'conn-note',
    name: 'Quick Connection Note',
    channel: 'connection',
    body: 'Hi {{firstName}}, came across your profile while exploring {{role}} work at {{company}}. Would love to connect and stay in touch for relevant opportunities and engineering insights!',
  },
  {
    id: 'recruiter-contract',
    name: 'Contract Role Outreach',
    channel: 'recruiter_dm',
    subject: 'Immediate Contract: {{role}} — {{location}}',
    body: `Hi {{firstName}},

I noticed your background as {{title}} at {{company}} and wanted to share a strong {{role}} contract opportunity ({{location}}).

Key details:
• Duration: Long-term contract (C2C / W2)
• Start: Immediate / 2 weeks
• Location: {{location}}

Would you be open to a quick 10-minute call this week, or feel free to share your updated resume?

Best,
{{senderName}}
{{senderContact}}`,
  },
  {
    id: 'hm-outreach',
    name: 'Hiring Manager Intro',
    channel: 'hiring_manager',
    subject: 'Strong {{role}} candidate / quick intro',
    body: `Hi {{firstName}},

Saw that {{company}} is scaling in the {{role}} space. I work closely with experienced engineers specializing in this stack and thought it might be helpful to connect.

Are you currently open to reviewing a couple of pre-vetted profiles for upcoming sprints? Happy to send concise summaries if useful.

Best regards,
{{senderName}}
{{senderContact}}`,
  },
  {
    id: 'followup-1',
    name: 'Polite Follow-Up',
    channel: 'followup',
    subject: 'Following up: {{role}} opportunity',
    body: `Hi {{firstName}},

Just floating this back to the top of your inbox in case timing is better now regarding the {{role}} opening. No worries if you're happy where you are at {{company}} — happy to reconnect down the road too!

Best,
{{senderName}}`,
  },
  {
    id: 'job-apply-dm',
    name: 'Direct Job Application DM',
    channel: 'application',
    body: `Hi {{firstName}},

I recently applied for the {{role}} opening at {{company}} and wanted to reach out directly. My recent experience maps closely to the core requirements, and I'd welcome the chance to discuss how I can contribute quickly.

Thank you for your time!
{{senderName}}
{{senderContact}}`,
  },
  {
    id: 'client-submission',
    name: 'Candidate Submission Summary',
    channel: 'submission',
    subject: 'Candidate Submission: {{fullName}} — {{role}}',
    body: `Hi {{firstName}},

Please find a brief summary for {{fullName}} for your {{role}} requirement:
• Current Role: {{title}} at {{company}}
• Location: {{location}}
• LinkedIn: {{linkedinUrl}}
• Availability: Immediate / Notice negotiable

Let me know if you'd like to schedule an interview slot.

Thanks,
{{senderName}}
{{senderContact}}`,
  },
];

export const TEMPLATE_VARIABLES = [
  { key: 'firstName', label: 'First Name' },
  { key: 'fullName', label: 'Full Name' },
  { key: 'title', label: 'Headline / Title' },
  { key: 'company', label: 'Company' },
  { key: 'role', label: 'Target Role' },
  { key: 'location', label: 'Location' },
  { key: 'linkedinUrl', label: 'LinkedIn URL' },
  { key: 'senderName', label: 'Your Name' },
  { key: 'senderContact', label: 'Your Email / Phone' },
] as const;

export const DEMO_PROFILES: DetectedProfile[] = [
  {
    id: 'demo-priya-sharma',
    fullName: 'Priya Sharma',
    firstName: 'Priya',
    lastName: 'Sharma',
    title: 'Staff Java & Spring Boot Engineer',
    company: 'Stripe',
    companyDomain: 'stripe.com',
    location: 'Seattle, WA',
    linkedinUrl: 'https://www.linkedin.com/in/priya-sharma-demo',
    avatarInitials: 'PS',
  },
  {
    id: 'demo-marcus-chen',
    fullName: 'Marcus Chen',
    firstName: 'Marcus',
    lastName: 'Chen',
    title: 'Principal Cloud & Kubernetes Architect',
    company: 'Datadog',
    companyDomain: 'datadoghq.com',
    location: 'New York, NY',
    linkedinUrl: 'https://www.linkedin.com/in/marcus-chen-demo',
    avatarInitials: 'MC',
  },
  {
    id: 'demo-elena-rostova',
    fullName: 'Elena Rostova',
    firstName: 'Elena',
    lastName: 'Rostova',
    title: 'Lead Technical Recruiter — Data & AI',
    company: 'Snowflake',
    companyDomain: 'snowflake.com',
    location: 'San Mateo, CA',
    linkedinUrl: 'https://www.linkedin.com/in/elena-rostova-demo',
    avatarInitials: 'ER',
  },
];
