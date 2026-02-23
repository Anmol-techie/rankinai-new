PROJECT BEACON
UI/UX Design Brief
22nd Feb 2026
Likith J
Table of Contents
1) Product Context .................................................................................................. 5
What Beacon does .........................................................................................................5
Core product philosophy.................................................................................................5
Design goals ..................................................................................................................6
2) Primary Users (Design for these people) ................................................................ 6
Main users .....................................................................................................................6
Daily usage pattern (important) .......................................................................................6
3) Core UX Principles (very important) ....................................................................... 7
1. Workflow-first, not database-first .................................................................................7
2. Progressive disclosure ................................................................................................7
3. Evidence-backed UX ...................................................................................................7
4. Calm UI .....................................................................................................................7
5. Scalable UI for more models ........................................................................................7
4) Global App Structure............................................................................................ 7
Left navigation (main tabs) ....................................................................................... 7
5) Global Header (persistent across all tabs) ............................................................. 8
Important note on location................................................................................................................. 8
6) Time Range Logic (critical for UI behavior) .............................................................. 8
Default = Latest run ........................................................................................................8
Time range options .........................................................................................................8
How KPI cards should display values................................................................................9
Example KPI display ........................................................................................................................... 9
Rank handling ................................................................................................................9
7) Multi-Model Scalability (must be designed now) ..................................................... 9
Design requirements ......................................................................................................9
Why ............................................................................................................................ 10
8) Right-Side Drawer Pattern (reusable across product) ............................................ 10
Used in: ....................................................................................................................... 10
Drawer rules ................................................................................................................ 10
9) Tab-by-Tab Screen Design .................................................................................. 10
TAB 1: Overview (Daily Command Center) ...................................................................... 10
Purpose........................................................................................................................................... 10
Layout (top to bottom) ..................................................................................................................... 10
A. KPI Strip (5 cards) ....................................................................................................................... 11
B. “What Changed Since Last Run” panel ....................................................................................... 11
C. Priority Alerts panel .................................................................................................................... 12
D. Starred Prompts widget.............................................................................................................. 12
E. Mini Model Snapshot widget ....................................................................................................... 12
F. Top Recommended Action (single card) ..................................................................................... 13
What should NOT be on Overview .................................................................................................... 13
TAB 2: Performance (Prompt-Level Analysis) ................................................................... 13
Purpose........................................................................................................................................... 13
Sub-tabs (inside Performance) .......................................................................................................... 13
2A) Discovery sub-tab .................................................................................................................... 14
2B) Comparison sub-tab ................................................................................................................ 15
2C) Trust sub-tab ........................................................................................................................... 15
TAB 3: Competitors (Battlefield View) ............................................................................. 16
Purpose........................................................................................................................................... 16
Layout (top to bottom) ..................................................................................................................... 16
A. Summary Strip............................................................................................................................ 17
B. Leaderboard (main block) .......................................................................................................... 17
C. Head-to-Head Matrix ................................................................................................................. 18
D. Win/Loss Reason Summaries .................................................................................................... 18
E. Emerging Threats ........................................................................................................................ 18
TAB 4: Sources (Influence Map) ..................................................................................... 18
Purpose........................................................................................................................................... 18
Layout (top to bottom) ..................................................................................................................... 19
A. Summary Strip............................................................................................................................ 19
B. Filters Bar ................................................................................................................................... 19
C. Main Sources Table .................................................................................................................... 19
D. Source Gaps Section (first-class section)................................................................................... 20
TAB 5: Actions (Priority Work Queue) .............................................................................. 20
Purpose........................................................................................................................................... 20
Layout (top to bottom) ..................................................................................................................... 21
A. Summary Strip............................................................................................................................ 21
B. Filters ......................................................................................................................................... 21
C. Priority Queue (Action Cards) ..................................................................................................... 21
D. Action Detail Drawer .................................................................................................................. 22
E. Completed Actions (collapsed section) ...................................................................................... 22
TAB 6: Settings (Configuration Only) ............................................................................... 22
Purpose........................................................................................................................................... 22
Internal Settings sub-navigation ........................................................................................................ 23
6A) Brand Profile ............................................................................................................................ 23
6B) Market & Location .................................................................................................................... 23
6C) Competitors (management) ..................................................................................................... 24
6D) Personas .................................................................................................................................. 24
6E) Prompt Library .......................................................................................................................... 24
6F) Run Schedule ........................................................................................................................... 24
6G) Models & Providers .................................................................................................................. 25
10) Chatbot Add-On (Beacon Analyst) – Bottom Right Widget .................................... 25
Purpose........................................................................................................................................... 25
Core principle .................................................................................................................................. 25
Chatbot widget design .................................................................................................. 26
Suggested tabs inside chat (optional but preferred) ......................................................... 26
Suggested prompt chips ............................................................................................... 26
What chatbot responses should include......................................................................... 26
Chatbot modes/use cases ............................................................................................ 27
11) Reusable Component System (please design with consistency) .......................... 27
Navigation & layout ...................................................................................................... 27
Metrics & summary ...................................................................................................... 27
Data display................................................................................................................. 27
Insight & action ............................................................................................................ 28
Filters.......................................................................................................................... 28
Status / badges ............................................................................................................ 28
Utilities ....................................................................................................................... 28
12) Cross-Tab Interaction Rules (important) ............................................................ 28
A. Deep-link behavior.................................................................................................... 28
B. Consistent click behavior .......................................................................................... 29
C. Keep labels human-friendly ....................................................................................... 29
13) Visual Style Direction ....................................................................................... 29
Visual cues ...................................................................................................................................... 29
14) Non-Negotiables (must follow) ......................................................................... 29
15) Final Outcome We Want ................................................................................... 30
UI/UX Design Brief: Beacon (AI Visibility /
GEO Tool) V1
We are building Beacon, an AI visibility command center (GEO tool) that helps brands
understand how visible they are in AI models like ChatGPT, Gemini, and Perplexity (and
later more models like Claude etc.).
This is not a traditional SEO dashboard. It should feel like a modern, premium, low-noise
command center for marketers and growth teams.
The product must help users answer, very quickly:
1. Are we visible in AI?
2. Are competitors beating us?
3. What changed?
4. Why did it change?
5. What should we do next?
Please use the structure and interaction logic below as the baseline for the design.
1) Product Context
What Beacon does
Beacon runs a set of generated prompts (Discovery, Comparison, Trust/Validation) across
multiple AI models and tracks:
• Visibility
• Share of Voice
• Ranking position
• First choice rate
• Trust sentiment
• Competitors
• Citations / source influence
• Recommendations / actions
Core product philosophy
This should not look like a backend data viewer.
It should feel like a decision-making tool for marketers.
Design goals
• Clean
• Premium
• Calm
• Easy to understand daily
• Evidence-backed (not vague insights)
• Scalable for more LLMs later
2) Primary Users (Design for these people)
Main users
• Marketing Manager / Growth Manager
• SEO / Content Lead
• PR / Brand Manager
• Agency Account Manager
Daily usage pattern (important)
Most users will use Beacon like a 10-minute morning check-in:
1. Open app
2. Check if visibility/rank changed
3. Check if any competitor is rising
4. Check if trust sentiment got worse
5. Check the top action to assign to team
6. Close app
So the UX should prioritize:
• status
• movement
• risks
• actions
and hide raw detail until clicked.
3) Core UX Principles (very important)
1. Workflow-first, not database-first
Users should not need to think in “prompts tables” or “citations tables.”
Design around user questions and workflows.
2. Progressive disclosure
Main screens = summaries and insights
Details = shown in right-side drawers only when clicked
3. Evidence-backed UX
Every insight/action should be traceable to:
• prompts
• sources
• competitor outcomes
• model outputs
4. Calm UI
Avoid clutter, long raw text, giant URL dumps, too many numbers on one screen.
5. Scalable UI for more models
Today: 3 models
Later: 4 to 6 models (enterprise)
Design must still work cleanly.
4) Global App Structure
Left navigation (main tabs)
1. Overview
2. Performance
3. Competitors
4. Sources
5. Actions
6. Settings
No extra top-level tabs like “Prompts” or “Platforms.”
5) Global Header (persistent across all tabs)
Please include a global header with:
• Brand / workspace name
• Location label (fixed in V1, not editable from header)
• Model filter dropdown
o All Models (default)
o ChatGPT
o Gemini
o Perplexity
o (future models later)
• Time range selector
o Latest (default)
o 7D
o 30D
o 90D
• Last run timestamp
• Optional: Run Now button (if permission is enabled)
Important note on location
For V1, the location/market is fixed once set up (example: Dubai, UAE).
Do not make it freely switchable in the header.
Just show it as a label.
If changed later, it should happen via Settings and show a warning (trend comparability
impact).
6) Time Range Logic (critical for UI behavior)
This is very important for how KPI cards and charts should behave.
Default = Latest run
When user opens Beacon, Overview should show the latest completed run.
Time range options
• Latest
• 7D
• 30D
• 90D
How KPI cards should display values
For 7D / 30D / 90D:
• Primary value = aggregated value over that period (average / weighted average
across runs)
• Secondary label = latest run value + delta vs previous run
Example KPI display
Visibility Score: 68% (7D average)
Small text: Latest 70% (+2 vs yesterday)
This helps users understand both:
• period performance
• current performance
Rank handling
Do not show a misleading “average rank” if it feels confusing.
Best practice:
• Show current rank in KPI
• Show trend over selected period in a sparkline/chart
7) Multi-Model Scalability (must be designed now)
We will add more LLMs over time (Claude and others, especially for enterprise plans).
Design requirements
• Default view should always be All Models aggregated
• Model-specific analysis should appear:
o in dropdown filters
o in drawers
o in compact model-mix indicators
• Do not create one tab per model
Why
The UI should still feel clean if we go from 3 models to 6 models.
8) Right-Side Drawer Pattern (reusable across product)
Please use a consistent right-side detail drawer across the app.
Used in:
• Performance prompt details
• Competitor details
• Source details
• Action details
Drawer rules
• Opens from right
• Closes with X and ESC
• Scrollable content
• Preserves page state underneath
• Can contain sections, mini tables, evidence blocks, CTA buttons
This is a key part of the UX consistency.
9) Tab-by-Tab Screen Design
TAB 1: Overview (Daily Command Center)
Purpose
This is the homepage and should answer in under ~20 seconds:
• Are we doing well?
• What changed?
• What needs attention?
Layout (top to bottom)
A. KPI Strip (5 cards)
Please include exactly these 5 KPI cards:
1. Visibility Score
2. Share of Voice
3. First Choice Rate
4. Trust Score (or Trust Sentiment split)
5. Competitive Rank
Each KPI card should include:
• value
• delta
• mini sparkline
• tooltip/info icon
Trust Score card suggestion
Use a mini stacked bar:
• Positive / Neutral / Negative %
with change in negative highlighted.
B. “What Changed Since Last Run” panel
Show max 5 key changes (clickable list)
Examples:
• Dropped from #2 to #4 for [Prompt X]
• Moved to #1 on Gemini for [Prompt Y]
• New competitor detected: [Brand]
• 3 negative trust mentions found
Each item should:
• have an icon
• have a severity level (info/warning/critical)
• be clickable and deep-link to the relevant tab/filter/drawer
C. Priority Alerts panel
Separate from “What Changed.”
This is only for urgent/high-impact issues.
Show max 3:
• Trust risk spike
• Major visibility drop
• Competitor now dominating comparison prompts
Each alert should be clickable.
D. Starred Prompts widget
Small table (max 5 prompts)
Columns:
• Prompt
• Avg Rank
• Delta
• Best Model
• Status (Winning / Needs Work / Missing)
Clicking a row should open the related prompt in:
Performance > relevant sub-tab > prompt drawer
E. Mini Model Snapshot widget
Compact view of performance by model:
• ChatGPT
• Gemini
• Perplexity
Each should show:
• Visibility Score
• Avg Rank
• Trend
Clicking a model applies the global model filter.
F. Top Recommended Action (single card)
Show the highest-priority action from the Actions tab:
• Action title
• Why it matters (1 line)
• Impact badge
• Affected prompts
• CTA: “View all actions”
What should NOT be on Overview
• Full prompt tables
• Full competitor leaderboard
• Full citations/source tables
• Raw LLM responses
• Settings / configuration content
Overview must stay clean and executive-friendly.
TAB 2: Performance (Prompt-Level Analysis)
Purpose
This tab is where users investigate:
• prompt performance
• wins/losses
• trust issues
Sub-tabs (inside Performance)
1. Discovery
2. Comparison
3. Trust
Each sub-tab should follow the same layout pattern:
• Summary strip
• Filters bar
• Main table
• Right-side detail drawer
2A) Discovery sub-tab
Summary strip (4 metrics)
• Discovery Visibility Rate
• Discovery First Choice Rate
• Average Discovery Rank
• Discovery Prompt Coverage
Filters
• Search prompt
• Status (Winning / Needs Work / Missing)
• Model filter
• Rank filter (Top 3 / Top 10 / >10)
• Starred only toggle
Main table columns
• Prompt
• Avg Rank
• Mentioned? (Yes/No)
• Best Model
• Trend
• Status
Row click → Prompt detail drawer
Drawer should include:
1. Prompt header
o Full prompt text
o Status
o Avg rank
o Last run
2. Model-by-model results
o GPT / Gemini / Perplexity
o Mentioned? yes/no
o Rank
o Response snippet (collapsed by default)
o Citation count
3. Competitor context
o Top brands for this prompt
o Your rank vs competitors
o “Who won this prompt?”
4. Prompt citations
o Top cited domains for this prompt
o Whether they mention user/competitor
5. Prompt-level recommendation
o One concise, contextual recommendation
2B) Comparison sub-tab
Summary strip (4 metrics)
• Win Rate
• Loss Rate
• Tie Rate
• Most Challenging Competitor
Filters
• Competitor filter
• Model filter
• Outcome filter (Win / Loss / Tie)
• Search prompt
Main table columns
• Prompt
• Competitor
• Outcome
• Win Confidence
• Best Model
• Trend
Row click → Comparison drawer
Drawer should include:
1. Prompt + outcome summary
2. Model-by-model comparison
3. Why competitor won (3 short reasons)
4. Source evidence
5. Suggested action
2C) Trust sub-tab
Summary strip (4 metrics)
• Trust Score
• Positive %
• Negative %
• High-Risk Prompt Count
Filters
• Sentiment (All / Positive / Neutral / Negative)
• Model filter
• Risk level
• Search prompt
Main table columns
• Prompt
• Sentiment
• Risk Level
• Models Affected
• Trend
• Primary Issue Tag
Row click → Trust drawer
Drawer should include:
1. Prompt summary
2. Model-by-model trust outputs
3. Highlighted phrases causing negative/neutral classification
4. Source evidence
5. Suggested fix
TAB 3: Competitors (Battlefield View)
Purpose
This tab answers:
• Who is beating us?
• Who is rising?
• Where are we losing?
Layout (top to bottom)
A. Summary Strip
Include 4 metrics:
• Your Current Rank
• Closest Competitor Gap
• Competitor Volatility
• New Competitors Detected
B. Leaderboard (main block)
Toggle chips above leaderboard
• All Competitors
• Tracked
• Auto-Detected
• New This Week
Leaderboard columns
• Rank
• Brand
• Share of Voice
• First Choice Rate
• Avg Rank
• Trend
Requirements:
• Highlight the user’s brand row
• Show top 10 by default
• Expand option for full list
Row click → Competitor detail drawer
Drawer should include:
1. Competitor snapshot
2. Top prompts where they outrank us
3. Source advantage (domains citing them but not us)
4. Suggested action
5. CTA to open Sources tab
C. Head-to-Head Matrix
Show top 3 competitors only (to avoid clutter)
Rows:
• Discovery Win Rate
• First Choice Rate
• Trust Score Delta
• Comparison Prompt Win Rate
This should be very visual and easy to scan.
D. Win/Loss Reason Summaries
Short plain-language bullets/cards:
• “We lose to X mainly on review sources and trust”
• “We beat Y on category relevance”
• “Z is rising due to forum citations”
E. Emerging Threats
Cards for new/rising competitors:
• Brand
• First seen
• SoV trend
• Where they appear (Discovery/Comparison/Trust)
• Why flagged
Threat labels:
• New entrant
• Fast riser
• Niche threat
• Indirect substitute
TAB 4: Sources (Influence Map)
Purpose
This tab should show:
• Which sources influence AI results
• Which sources favor competitors
• Where user should focus PR/content/reputation efforts
Layout (top to bottom)
A. Summary Strip
Include:
• Total Citations
• Unique Domains
• Owned vs Earned Mix
• Top Influencing Domain
B. Filters Bar
Include:
• Time range
• Bucket filter (Discovery / Comparison / Trust)
• Model filter
• Source type filter
• Competitor filter
• “Competitor Wins Only” toggle
• Search domain
C. Main Sources Table
Columns
• Domain
• Influence Score
• Times Cited
• Mentions You
• Mentions Competitors
• Primary Bucket
• Model Mix
• Trend
Notes
• Show domain by default, not long URLs
• Use badges for source types
• Sort by Influence Score (not just raw citation count)
Row click → Source detail drawer
Drawer should include:
1. 3. 4. Source snapshot (domain, type, first seen, last seen)
2. Influence breakdown (which buckets/models)
Brand vs competitor mention matrix
Top prompt examples (where this source appears)
5. Suggested action
D. Source Gaps Section (first-class section)
This is a very important feature.
Please make it visible, not hidden under filters.
Show sources that:
• cite competitors
• but do not cite the user
Columns
• Domain
• Cites Competitor(s)
• Cites You?
• Used In (Discovery / Comparison / Trust)
• Impact Level
• Suggested Action Type
Quick chips
• High Impact
• Discovery Only
• Trust Risk
• New This Month
TAB 5: Actions (Priority Work Queue)
Purpose
This is the most important value tab.
It converts analytics into action.
This tab should feel like a work queue, not a report.
Layout (top to bottom)
A. Summary Strip
Include:
• High Priority Actions (open)
• Estimated Visibility Uplift (range)
• Actions In Progress
• Recently Resolved
B. Filters
Include:
• Priority
• Status
• Action Type
• Impact Area
• Model Impact
• Search
C. Priority Queue (Action Cards)
Please use cards, not a dense table.
Show top 10 active actions (prioritized).
Each action card must include:
1. Priority badge
2. Verb-led title
o Example: “Get listed on top Dubai review directories”
3. Why this matters (1 to 2 lines, evidence-based)
4. Impact chips
o Impact level
o Estimated uplift
o Affected prompts
o Affected models
5. Evidence preview link
o “View evidence (3 prompts, 2 sources)”
6. Status control
o Not Started / In Progress / Done
7. Quick actions
o Copy Brief
o View Evidence
D. Action Detail Drawer
When user clicks an action, open the right drawer with:
1. Action summary
2. Why generated
3. Prompt evidence block
4. Source evidence block
5. Model evidence block
6. Suggested execution plan
o What to do
o Where to do it
o What success looks like
7. Copy Brief preview/output
o This is important for teams to paste into Slack/Jira/email
E. Completed Actions (collapsed section)
At bottom:
• Completed action list
• Completion date
• Optional observed impact
• Reopen option
TAB 6: Settings (Configuration Only)
Purpose
Settings should manage configuration only.
No analytics should appear here.
Internal Settings sub-navigation
1. Brand Profile
2. Market & Location
3. Competitors
4. Personas
5. Prompt Library
6. Run Schedule
7. Models & Providers
8. Team & Access (future)
9. Billing (optional)
6A) Brand Profile
Include:
• Website URL
• Crawl status + last crawl
• Re-crawl button
• Editable AI brand summary fields:
o About brand
o Products/services
o Value proposition
o Target customers
o Keywords/topics
• Brand terms / exclusions
• Recent brand updates note
6B) Market & Location
Include:
• Scope (Global / Country / City)
• Country dropdown
• City/area field
• Primary language
Important:
Changing this should show warning:
“This may affect trend comparability.”
6C) Competitors (management)
This is where competitors are managed, not analyzed.
Include:
• Manual competitors table
• AI-suggested competitors queue (Track / Ignore)
• Option to pin core competitors for comparison prompts
6D) Personas
Include:
• Auto-generated persona cards
• Include/exclude toggles
• Add custom persona form
• (Optional later) persona priority ordering
6E) Prompt Library
Include:
• Prompt counts by bucket (Discovery / Comparison / Trust)
• Plan limit + selected prompt count + progress bar
• Custom prompts manager
• Star/favorite prompts
• Regenerate prompt library button (with warning modal)
Warning text:
“Regenerating prompts may affect trend comparability.”
6F) Run Schedule
Include:
• Auto-run toggle
• Frequency (Daily / Twice weekly / Weekly)
• Run time + timezone
• Scheduled prompt set (all / starred / custom later)
• Notification settings:
o Email summary
o Major rank drop alert
o Trust spike alert
6G) Models & Providers
Include:
• Enabled model list (ChatGPT, Gemini, Perplexity, future models)
• Provider/API status
• Last successful run
• Sampling mode:
o Standard (3 runs)
o High Confidence (5 runs, plan-based)
10) Chatbot Add-On (Beacon Analyst) – Bottom Right
Widget
We are planning to add a chatbot as a paid add-on. This is not a gimmick.
It should behave like an AI analyst inside the product, using our stored data.
Purpose
Users can ask:
• what changed
• why metrics moved
• what actions to take
• summary reports
• comparisons over time
Core principle
The chatbot must be grounded in Beacon’s actual data:
• runs
• prompts
• sources
• competitors
• actions
• metric definitions
It should never invent data.
Chatbot widget design
Bottom-right floating widget (collapsed by default)
When opened:
• Header: “Beacon Analyst”
• Respect current context:
o selected time range
o selected model filter
o fixed location
Suggested tabs inside chat (optional but preferred)
• Ask
• Insights
• Reports
Suggested prompt chips
• What changed since last run?
• Why did visibility drop?
• Top source gaps this week
• Who is rising fastest?
• Top actions for this week
• Draft a weekly update for my team
What chatbot responses should include
Every response should include:
1. Clear answer in plain language
2. Evidence summary
o prompts used
o sources used
o runs used
3. Deep-link buttons
o Open in Performance
o Open in Sources
o Open in Actions
Chatbot modes/use cases
1. Explain
2. Investigate
3. Recommend
4. Report
o metric definitions + context
o changes, drops, trends, competitor movement
o suggest actions and priorities
o generate summary text user can copy/share
Important:
The chatbot should complement the UI, not replace it.
11) Reusable Component System (please design with
consistency)
Please create/standardize these reusable components:
Navigation & layout
• Left Sidebar Navigation
• Global Header Bar
• Sub-tab Switcher
• Right-side Drawer
Metrics & summary
• KPI Card
• Summary Strip Container
• Tooltip / info icon
• Trend indicator / sparkline
Data display
• Standard Table
• Compact Table Widget
• Matrix Grid (Head-to-head)
• Model mix indicator
• Sentiment mini bar
Insight & action
• Insight Feed Item (“What Changed”)
• Alert Card
• Threat Card
• Action Card (critical)
• Recommendation Teaser Card
Filters
• Filter Bar
• Dropdowns
• Toggle chips
• Search field
Status / badges
• Status Badge (Winning, Missing, Risk etc.)
• Type Badge (Source type, Action type)
• Severity Badge
Utilities
• Empty State Block
• Loading skeletons
• Toast notifications
• Confirmation modal
• Inline warning banner
12) Cross-Tab Interaction Rules (important)
A. Deep-link behavior
Clicking insights/alerts should take users directly to the correct tab + filtered view + drawer
where possible.
Examples:
• Overview “Dropped for Prompt X” → Performance > Discovery > Prompt X drawer
• Overview “New competitor” → Competitors tab
• Source gap → Sources tab filtered + option to create action
• Action evidence → open corresponding Performance/Source drawers
B. Consistent click behavior
• Table row click = open right drawer
• Alerts = deep-link
• Main pages should not navigate to separate detail pages unless absolutely necessary
C. Keep labels human-friendly
Avoid backend/internal terminology.
Use language marketers understand.
13) Visual Style Direction
The product should feel:
• premium
• trustworthy
• modern
• calm
• operator-focused
It should not feel like:
• noisy SEO dashboard
• engineering console
• cluttered analytics admin panel
Visual cues
• clean spacing
• strong hierarchy
• restrained use of colors
• readable typography
• soft card surfaces
• minimal visual noise
14) Non-Negotiables (must follow)
1. 3. No raw LLM responses on main screens
2. Main screens are summary-first
Drawers are the primary detail view
4. 5. 6. 7. 8. Location is fixed in V1 (display-only in header)
UI must scale to more LLMs later
Time range behavior must support Latest / 7D / 30D / 90D clearly
Insights and actions must be evidence-backed
Settings should contain configuration only (no analytics)
15) Final Outcome We Want
A user should open Beacon and immediately feel:
• I know how we’re doing in AI
• I know what changed
• I know who is beating us
• I know why
• I know what to do next
That is the benchmark for the design.