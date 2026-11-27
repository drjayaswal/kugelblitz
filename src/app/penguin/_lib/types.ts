export type Status = "red" | "amber" | "green"
export type Severity = "P0" | "P1" | "P2" | "P3"
export type Quality = "excellent" | "good" | "fair" | "poor"
export type Verdict = "request-changes" | "review-with-caution" | "looks-good"
export type FileChange = "added" | "modified" | "deleted"
export type RepoKey = "frontend" | "backend"

export interface RepoMeta {
  key: RepoKey
  label: string
  name: string
}

export interface BranchInfo {
  name: string
  remote: boolean
  hash: string
  date: string
  subject: string
  current: boolean
}

export interface RepoInfo extends RepoMeta {
  available: boolean
  error: string | null
  currentBranch: string | null
                                                                    
  currentUser: string | null
  branches: BranchInfo[]
}

export interface GraphCommit {
  hash: string
  parents: string[]
  author: string
  date: string
  subject: string
}

export interface GraphData {
  commits: GraphCommit[]
  branches: BranchInfo[]
  truncated: boolean
}

export interface CommitPage {
  commits: CommitInfo[]
  hasMore: boolean
}

export interface ReviewFinding {
  id: string
  severity: Severity
  title: string
  location: string
  problem: string
  impact: string
  fix: string
  evidence: string
  status: "open" | "resolved"
  resolvedIn: string | null
  resolvedAt: string | null
  resolvedNote: string | null
  needsAttention: boolean
  attentionNote: string | null
                                                                                   
  confirmed: boolean
  confirmedNote: string | null
                                                                                       
  future: boolean
}

export interface CommitTime {
  time: number
  hash: string
}

export interface NextTabsProps {
  value?: string
  onValueChange?: (value: string) => void
  defaultValue?: string
  tabs: {
    delay?: number
    disabled?: boolean
    label: string | React.ReactNode
    labelBadge?: React.ReactNode
    value: string
    component: React.ReactNode | React.LazyExoticComponent<(props: any) => React.JSX.Element>
  }[]
  persistKey?: string
  shouldPersist?: boolean
  tabsClassNames?: {
    base?: string
    tabList?: string
    cursor?: string
    tab?: string
    tabContent?: string
    panel?: string
    extra?: string
  }
  delayTabs?: boolean
  extra?: React.ReactNode
}

export interface ReviewFileRow {
  path: string
  change: FileChange
  status: Status
  note: string
}

export interface ReviewCheck {
  status: "green" | "red" | "grey"
  command: string
  result: string
}

export interface Review {
                                                       
  fileName: string
                                          
  id: string
  repo: RepoKey
  generatedAt: string
  branch: string
                                                                                          
  target: { kind: string; commit: string | null; title: string | null }
                                                                              
  screenshots: string[]
                                                                             
  responses: string[]
  data: string[]
  files: {
    changed: number
    added: number
    modified: number
    deleted: number
    insertions: number
    deletions: number
  }
  changeType: string[]
  verdict: Verdict
  score: number
                                                                                   
  commitScore: number | null
  quality: Quality
  summary: { red: number; amber: number; green: number; info: number }
  before: string
  after: string
  effects: string[]
  filesReviewed: ReviewFileRow[]
  findings: ReviewFinding[]
  checks: ReviewCheck[]
  gaps: string[]
  info: string[]
}

export interface CommitFile {
  path: string
  change: FileChange
  insertions: number
  deletions: number
}

export interface CommitInfo {
  repo: RepoKey
  hash: string
  shortHash: string
  subject: string
  body: string
  author: string
  date: string
  insertions: number
  deletions: number
  files: CommitFile[]
  review: Review | null
                                                   
  history: ReviewRunSummary[]
                                                                                                     
  branches?: string[]
                                                                                                
  mergedInto?: string[]
}

export interface ReviewRunSummary {
  id: string
  generatedAt: string
  verdict: Verdict
  score: number
  open: number
  resolved: number
  attention: number
}

export interface CommitsData {
  branch: string
  base: string | null
  commits: CommitInfo[]
}

export interface DiffFile {
  path: string
  change: FileChange
  patch: string
  truncated: boolean
}

export interface CommittableItem {
  path: string
  line: number | null
  priority: "high" | "medium" | "low"
  issue: string
  fix: string
}

export interface CommittableCheck {
  status: "green" | "red" | "grey"
  command: string
  result: string
}

export interface CommittableRun {
  fileName: string
  repo: RepoKey
                                                
  author: string
  generatedAt: string
  branch: string
  verdict: "committable" | "needs-attention"
  files: { total: number; staged: number; unstaged: number; untracked: number }
  attention: CommittableItem[]
  safeFiles: string[]
  checks: CommittableCheck[]
}

export interface DocFile {
                                                               
  path: string
  repo: RepoKey
  title: string
  folder: string
}

export interface DocGroup {
  key: string
  repo: RepoKey
  label: string
  files: DocFile[]
}

export type QuestionKind = "frontend" | "backend"

export type QuestionPriority = "P0" | "P1" | "P2" | "P3"

export interface QuestionItem {
  id: string
  code: string | null
  priority: QuestionPriority | null
  category: string
  question: string
  answer: string
  answered: boolean
  createdAt: string
  updatedAt: string
}

export interface ExplainRun {
                                                                          
  fileName: string
  repo: RepoKey
                                                
  author: string
  generatedAt: string
  question: string
  problem: string
  sourceFiles: string[]
  reason: string
  solution: string
  approach: string[]
  advice: string
}

export interface GitGuideStep {
  title: string
  explain: string
  commands: string[]
  expect: string
  ifWrong: string
}

export interface GitGuideQuestion {
  question: string
  options: string[]
}

export interface GitGuideRun {
                                                                          
  fileName: string
  repo: RepoKey
                                                
  author: string
  generatedAt: string
  question: string
  goal: string
  approach: string
  steps: GitGuideStep[]
  questions: GitGuideQuestion[]
}

export interface ActivityDay {
  commits: number
  files: number
  insertions: number
  deletions: number
}

export interface ActivityAuthor {
  name: string
  commits: number
  files: number
  insertions: number
  deletions: number
                                                      
  days: Record<string, ActivityDay>
}

export interface ActivityData {
                           
  authors: ActivityAuthor[]
  truncated: boolean
}

export type PlaygroundKind = "branch" | "commit" | "merge" | "push" | "remote"

export interface PlaygroundNode {
  id: string
  kind: PlaygroundKind
  label: string
  x: number
  y: number
                                                                                                    
  origin?: boolean
                                                   
  count?: number
                                                          
  hash?: string
                                 
  date?: string
                                                                  
  detail?: string
}

export interface PlaygroundEdge {
  id: string
  from: string
  to: string
}

export interface PlaygroundDataset {
  repo: RepoKey
  name: string
  nodes: PlaygroundNode[]
  edges: PlaygroundEdge[]
  generatedAt: string
}

export interface Contributor {
  name: string
  commits: number
                            
  lastDate: string
}

export type TodoStatus = "todo" | "done" | "future"

export interface TodoItem {
  id: string
  text: string
  status: TodoStatus
  createdAt: string
  doneAt: string | null
}

export interface FileDay {
                                             
  date: string
  commits: number
                                                             
  files: { path: string; commits: number; change: FileChange }[]
}

export interface FileActivity {
                          
  days: FileDay[]
  truncated: boolean
}

export type DbBackupAction = "backup" | "restore"

                                                                                       
                                                                                                  
export type DbBackupFileStatus = "current" | "replaced" | "deleted"

export interface DbBackupRun {
                                                                          
  fileName: string
  repo: RepoKey
  author: string
  generatedAt: string
  action: DbBackupAction
                                                           
  database: string
                                                                       
  file: string
                                                           
  backupName: string
  sizeBytes: number
  tables: number | null
  migrations: number | null
                                          
  fileModifiedAt: string
  fileStatus: DbBackupFileStatus
}

export interface DbBackupFile {
  name: string
  path: string
  sizeBytes: number
  modifiedAt: string
}

export interface DbBackupData {
  dir: string
  runs: DbBackupRun[]
  files: DbBackupFile[]
}
