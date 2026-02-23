UI/UX Addendum
Wireframe Checklist + Component Specs + UX Details
1) Screen-by-Screen Wireframe Checklist (Designer QA)
Use this as a checklist while designing each screen so nothing is missed.
A. Global App Shell (All Screens)
Must include
• Left sidebar nav (Overview, Performance, Competitors, Sources, Actions, Settings)
• Global header
o Brand/workspace name
o Location label (fixed)
o Model dropdown (All Models default)
o Time range selector (Latest / 7D / 30D / 90D)
o Last run timestamp
o Optional Run Now button
• Reusable right-side drawer pattern (for all detail views)
QA checks
• Filters in header update page content consistently
• Page state is preserved when switching tabs
• Drawer opens from right
• Drawer closes via X and ESC
• Tooltips supported globally
• Empty states and loading states designed
B. Overview Screen Checklist
Section 1: KPI Strip (5 cards)
• Visibility Score
• Share of Voice
• First Choice Rate
• Trust Score / Sentiment
• Competitive Rank
• Each card includes:
o main value
o delta
o sparkline
o tooltip
o secondary label (Latest value)
Section 2: What Changed Since Last Run
• Max 5 items
• Each item has icon + severity
• Each item clickable
• Click deep-links to correct screen/drawer
Section 3: Priority Alerts
• Max 3 alerts
• Severity badge (High/Med/Low)
• Click opens relevant flow
Section 4: Starred Prompts Widget
• Compact table (max 5 rows)
• Columns: Prompt / Avg Rank / Delta / Best Model / Status
• Row click opens Performance drawer
Section 5: Mini Model Snapshot
• GPT card
• Gemini card
• Perplexity card
• Each shows Visibility / Avg Rank / Trend
• Click applies model filter
Section 6: Top Recommended Action
• Single action teaser card
• Action title
• Why line
• Impact badge
• CTA to Actions tab
QA checks
• No full tables
• No raw LLM response text
• No long URLs
• Scannable in <20 seconds
C. Performance Screen Checklist
Top-level
• Sub-tabs: Discovery / Comparison / Trust
• Shared layout structure across all sub-tabs:
o Summary strip
o Filters bar
o Main table
o Right-side drawer
C1. Discovery Sub-tab
Summary strip
• Discovery Visibility Rate
• Discovery First Choice Rate
• Avg Discovery Rank
• Prompt Coverage
Filters
• Search prompt
• Status filter
• Model filter
• Rank filter
• Starred only toggle
Main table
• Prompt
• Avg Rank
• Mentioned?
• Best Model
• Trend
• Status
• Row hover state
• Row click opens drawer
Drawer
• Prompt header (full prompt, status, avg rank, last run)
• Model-by-model results (GPT/Gemini/Perplexity)
• Response snippets (collapsed by default)
• Competitor context
• Prompt citations
• Prompt recommendation
• Link: View in Sources
C2. Comparison Sub-tab
Summary strip
• Win Rate
• Loss Rate
• Tie Rate
• Most Challenging Competitor
Filters
• Competitor filter
• Model filter
• Outcome filter
• Search prompt
Main table
• Prompt
• Competitor
• Outcome
• Win Confidence
• Best Model
• Trend
• Clear win/loss/tie styling
• Row click opens drawer
Drawer
• Prompt + outcome summary
• Model-by-model comparison
• Why competitor won (reason list)
• Source evidence
• Suggested action
C3. Trust Sub-tab
Summary strip
• Trust Score
• Positive %
• Negative %
• High-risk prompt count
Filters
• Sentiment filter
• Model filter
• Risk filter
• Search prompt
Main table
• Prompt
• Sentiment
• Risk Level
• Models Affected
• Trend
• Primary Issue Tag
• Row click opens drawer
Drawer
• Prompt summary
• Model-by-model trust outputs
• Highlighted phrases (negative/neutral triggers)
• Source evidence
• Suggested fix
QA checks (Performance)
• No duplicate competitor leaderboard here
• No giant source table here
• Drawer design consistent across all 3 sub-tabs
D. Competitors Screen Checklist
Section 1: Summary strip
• Your Current Rank
• Closest Competitor Gap
• Competitor Volatility
• New Competitors Detected
Section 2: Leaderboard
• Toggle chips: All / Tracked / Auto / New This Week
• Columns:
o Rank
o Brand
o Share of Voice
o First Choice Rate
o Avg Rank
o Trend
• User row highlighted
• Top 10 default
• Expand option
• Row click opens competitor drawer
Section 3: Head-to-Head Matrix
• Top 3 competitors only
• Rows:
o Discovery Win Rate
o First Choice Rate
o Trust Score Delta
o Comparison Win Rate
Section 4: Win/Loss Reasons
• Plain-language summary cards/bullets for top competitors
Section 5: Emerging Threats
• Threat cards with:
o brand name
o first seen
o trend
o where they appear
o why flagged
o threat type label
Competitor Drawer
• Snapshot
• Top prompts where they outrank user
• Source advantage
• Suggested action
• CTA to Sources tab
QA checks
• No raw prompt dumps
• No long citation lists
• Feels strategic, not cluttered
E. Sources Screen Checklist
Section 1: Summary strip
• Total Citations
• Unique Domains
• Owned vs Earned Mix
• Top Influencing Domain
Section 2: Filters
• Time range
• Bucket filter
• Model filter
• Source type filter
• Competitor filter
• Competitor Wins Only toggle
• Search domain
Section 3: Main Sources Table
• Domain
• Influence Score
• Times Cited
• Mentions You
• Mentions Competitors
• Primary Bucket
• Model Mix
• Trend
• Default sort = Influence Score
• Row click opens source drawer
Section 4: Source Gaps (first-class)
• Clearly visible dedicated section
• Columns:
o Domain
o Cites Competitor(s)
o Cites You?
o Used In
o Impact Level
o Suggested Action Type
• Quick chips:
o High Impact
o Discovery Only
o Trust Risk
o New This Month
Source Drawer
• Source snapshot
• Influence breakdown
• Brand vs competitor mention matrix
• Top prompt examples
• Suggested action
QA checks
• Domain-first display (not full URLs)
• Source types tagged clearly
• Source gaps are easy to discover
F. Actions Screen Checklist
Section 1: Summary strip
• High Priority Actions
• Estimated Visibility Uplift
• Actions In Progress
• Recently Resolved
Section 2: Filters
• Priority
• Status
• Action Type
• Impact Area
• Model Impact
• Search
Section 3: Priority Queue (cards)
• Card-based layout (not table)
• Top 10 active actions visible
• Each card includes:
o Priority badge
o Verb-led title
o Why this matters
o Impact chips
o Evidence preview link
o Status control
o Copy Brief button
o View Evidence button
Action Drawer
• Action summary
• Why generated
• Prompt evidence block
• Source evidence block
• Model evidence block
• Suggested execution plan
• Copy Brief preview
Section 4: Completed Actions
• Collapsed by default
• Completion date shown
• Optional observed impact
• Reopen action
QA checks
• Actions are specific and evidence-backed
• No vague generic tasks
• Feels like a work queue
G. Settings Screen Checklist
Internal Settings Nav
• Brand Profile
• Market & Location
• Competitors
• Personas
• Prompt Library
• Run Schedule
• Models & Providers
• Team & Access (future)
• Billing (optional)
G1. Brand Profile
• Website URL
• Crawl status + last crawl
• Re-crawl button
• Editable AI summary fields
• Brand terms / exclusions
• Recent brand updates field
G2. Market & Location
• Scope selector
• Country dropdown
• City/area field
• Primary language
• Warning on save if changed
G3. Competitors
• Manual competitors table
• AI-suggested competitors queue
• Track / Ignore actions
• Core competitor pinning
G4. Personas
• Auto-generated persona cards
• Include/exclude toggles
• Add custom persona form
G5. Prompt Library
• Prompt counts by bucket
• Plan limit + selected count + progress bar
• Custom prompt manager
• Star/favorite control
• Regenerate prompts + warning modal
G6. Run Schedule
• Auto-run toggle
• Frequency selector
• Run time + timezone
• Scheduled prompt set selector
• Notification toggles
G7. Models & Providers
• Enabled model list
• Provider/API status
• Last successful run
• Sampling mode selector
QA checks
• Settings has no analytics charts
• Advanced options can be collapsible
• Change-impact warning is shown where needed
H. Chatbot (Beacon Analyst) Widget Checklist
Collapsed state
• Bottom-right floating button
• Unobtrusive and non-blocking
Open state
• Header: Beacon Analyst
• Respects current context (time range, model filter, fixed location)
• Ask / Insights / Reports tabs (preferred)
• Suggested prompt chips visible
Response layout
• Plain-language answer
• Evidence summary block
• Deep-link buttons (Open in Performance / Sources / Actions)
• Confidence/uncertainty language if needed
QA checks
• Chat does not replace dashboards
• Chat does not show ungrounded answers
• Every recommendation traces to evidence
2) Component Specs (Designer + Developer Handoff)
This is the shared UI system to keep the product consistent.
A. Navigation Components
1. Left Sidebar Navigation
Purpose: Main app navigation
States: Default / Hover / Active / Collapsed
Contents: Icon + label
Special: Settings placed at bottom
2. Global Header Bar
Purpose: Persistent context + global filters
Includes: Brand, location label, model filter, time range, last run, Run Now
3. Sub-tab Switcher
Purpose: Performance tab sub-navigation
Tabs: Discovery / Comparison / Trust
B. Metric & Summary Components
4. KPI Card
Purpose: Core metric display
Fields:
• Label
• Main value
• Delta
• Sparkline
• Tooltip icon
• Secondary value label (Latest)
Variants:
• Numeric
• Percentage
• Rank
• Sentiment split
5. Summary Strip Container
Purpose: Row container for KPI cards
Behavior: Responsive wrap on smaller screens
C. Table & Grid Components
6. Standard Table
Used in: Performance, Competitors, Sources
Features:
• Sortable headers
• Row hover
• Row click → drawer
• Sticky header
• Empty state
• Loading skeleton
7. Compact Table Widget
Used in: Overview (Starred Prompts)
Features: Denser but simple, limited columns
8. Matrix Grid
Used in: Head-to-Head
Features: Row labels, column labels, value cells, color cues, tooltips
D. Card Components
9. Insight Feed Item
Used in: What Changed panel
Fields: Icon, text, severity, timestamp (optional), clickable state
10. Alert Card
Used in: Priority Alerts
Fields: Severity badge, issue summary, CTA or click state
11. Threat Card
Used in: Emerging Threats
Fields: Brand, trend, type badge, why flagged
12. Action Card (Critical)
Used in: Actions tab
Fields:
• Priority badge
• Title
• Why line
• Impact chips
• Evidence link
• Status control
• Buttons
13. Recommendation Teaser Card
Used in: Overview top action
Fields: Title, why line, impact, CTA
E. Filters & Inputs
14. Filter Bar Container
Used in: Performance, Sources, Actions
Contents: Search + dropdowns + chips + toggles
15. Filter Dropdown
Standardize for all dropdowns
• Model
• Status
• Source type
• Priority
• Time range (if local)
16. Toggle Chips
Used for quick filters
Examples:
• All / Tracked / Auto
• High Impact / Trust Risk
17. Search Input
Used for: Prompts, domains, actions, competitors
Features: Search icon, clear action
F. Status & Label Components
18. Status Badge
Examples:
• Winning / Needs Work / Missing
• Win / Loss / Tie
• Positive / Neutral / Negative
• High / Medium / Low
19. Type Badge
Examples:
• Source type (Owned, Reviews, News)
• Threat type
• Action type
20. Trend Indicator
Fields: Arrow + delta value
States: Up / Down / Flat
21. Tooltip / Info Icon
Purpose: KPI definitions, metric clarity
Behavior: Hover on desktop, tap on mobile
G. Drawer & Evidence Components
22. Right-Side Detail Drawer (Core pattern)
Used in: Prompt, competitor, source, action detail
Features:
• Header + close
• Scrollable content
• Section blocks
• Optional sticky footer CTA
23. Drawer Section Block
Purpose: Reusable internal section container
Examples: “Model Results”, “Source Evidence”, “Suggested Action”
24. Evidence Block
Used in: Action drawer, Chatbot answers
Variants:
• Prompt Evidence
• Source Evidence
• Model Evidence
H. Chart & Visual Components
25. Sparkline
Used in: KPI cards, compact trends
26. Mini Trend Chart
Used in: Drawers, some detailed widgets
27. Sentiment Stacked Bar
Used in: Trust score presentation
28. Model Mix Indicator
Used in: Sources table / drawers
Can be: icons, chips, small segmented indicator
29. Progress Bar
Used in: Prompt Library selected count vs plan limit
I. Settings Form Components
30. Form Section Container
Used in: Settings subsections
Fields: Title, help text, content area
31. Editable Text Area
Used in: AI summary, brand notes, updates
32. Toggle Switch
Used in: Auto-run, persona include/exclude, model enable/disable
33. Confirmation Modal
Used when: changes affect trend comparability
Examples:
• Market/location change
• Regenerate prompts
• Competitor changes
34. Inline Warning Banner
Text example: “This change may affect trend comparability.”
J. Utility Components
35. Empty State Block
Fields: Icon, title, explanation, optional CTA
36. Loading Skeleton
Must exist for: tables, cards, drawers, widgets
37. Toast Notification
Examples:
• Copied brief
• Changes saved
• Action updated
• Prompt regenerated
38. Deep-link CTA / Link Chip
Examples:
• Open in Sources
• Open in Performance
• View All Actions
3) Empty State Guidance (Designer + UX Copy)
These should feel reassuring and useful, not like errors.
Overview Empty States
• No major changes
“No major changes since the last run. Your visibility is stable.”
• No alerts
“No priority alerts right now.”
• No starred prompts
“Star important prompts to track them here every day.”
Performance Empty States
• No prompts in filter
“No prompts match these filters. Try removing a filter or search term.”
• No trust risks
“No high-risk trust prompts found in this period.”
Competitors Empty States
• No emerging threats
“No new competitors detected in this period.”
• No auto-detected competitors yet
“We’ll show newly detected competitors as more runs complete.”
Sources Empty States
• No source gaps
“Great news. No high-impact competitor-only source gaps found right now.”
• No sources in filter
“No sources match the current filters.”
Actions Empty States
• No actions generated
“No actions generated yet. Complete a run to get recommendations.”
• No high priority actions
“No high-priority actions right now. You’re in a strong position.”
Settings Empty/Helper States
• No custom personas
“No custom personas added yet. Auto-generated personas are active.”
• No custom prompts
“Add custom prompts to track brand-specific searches.”
4) Loading State Guidance
Your product runs and analysis can take time, so polished loading states are important.
General rules
• Use skeletons instead of spinners where possible
• Show progress context where useful (“Analyzing sources”, “Scoring competitors”)
• Avoid blank pages
Overview Loading
• Skeleton KPI cards
• Skeleton widgets for What Changed, Alerts, Starred Prompts
Performance Loading
• Skeleton summary strip
• Skeleton table rows
• Drawer skeleton sections (if row clicked before detail loads)
Competitors Loading
• Skeleton leaderboard
• Skeleton threat cards
• Matrix placeholder
Sources Loading
• Skeleton source table
• Skeleton source gap block
Actions Loading
• Skeleton action cards (3 to 5 visible)
• Drawer skeleton for evidence sections
Settings Loading
• Form skeletons and disabled save buttons until ready
Chatbot Loading
• Use conversational loading states:
o “Checking last runs…”
o “Comparing competitor changes…”
o “Building recommendation with evidence…”
5) KPI Tooltip Copy (Ready-to-use UX copy)
These should be short, consistent, and plain-language.
Visibility Score
Tooltip:
“A weighted score showing how often and how prominently your brand appears in discovery
prompts across selected AI models.”
Share of Voice
Tooltip:
“Your share of total brand mentions across tracked prompts, compared with competitors,
within the selected time range.”
First Choice Rate
Tooltip:
“The percentage of discovery prompts where your brand is ranked or recommended in the
first position.”
Trust Score
Tooltip:
“A summary of trust sentiment across trust/validation prompts, based on how AI models
describe your brand (positive, neutral, or negative).”
Competitive Rank
Tooltip:
“Your current position in the competitor leaderboard based on AI visibility performance in
the selected market.”
Discovery Visibility Rate
Tooltip:
models.”
“The percentage of discovery prompts where your brand is mentioned by the selected AI
Average Rank
Tooltip:
“Your average position when your brand is mentioned in relevant prompts. Lower is better
(rank 1 is strongest).”
Win Rate (Comparison)
Tooltip:
“The percentage of comparison prompts where your brand is favored over the selected
competitor.”
Loss Rate (Comparison)
Tooltip:
“The percentage of comparison prompts where the competitor is favored over your brand.”
Trust Risk (or High-Risk Prompt Count)
Tooltip:
“The number of trust prompts with negative or concerning AI responses that may affect
customer confidence.”
Influence Score (Sources)
Tooltip:
“A weighted score showing how strongly a source/domain influences AI responses across
prompts and models.”
Owned vs Earned Mix
Tooltip:
“The proportion of AI-cited sources that are your owned channels versus third-party sources
like reviews, directories, blogs, and media.”
Estimated Visibility Uplift (Actions)
Tooltip:
actions.”
“A projected improvement range based on the expected impact of completing recommended
Competitor Volatility
Tooltip:
“How much competitor rankings and visibility are changing over time. High volatility means
the landscape is shifting quickly.”
6) Interaction Rules (Short version for Designer + Dev)
These rules should be implemented consistently.
Rule 1
Table row click = right drawer
No separate detail pages unless unavoidable.
Rule 2
Overview alerts and change items = deep-links
They should open the exact filtered view and relevant drawer when possible.
Rule 3
Main screens = summaries
Raw LLM text and long source details only in drawers.
Rule 4
Context carries across the app
Selected time range + model filter should persist when moving between tabs.
Rule 5
Location is fixed in V1
Show as label in header, not editable there.
7) Chatbot (Beacon Analyst) UX Details (Add-On)
This is a paid add-on and should feel like an intelligent analyst layer, not a generic chatbot.
Chatbot purpose
It should help users:
• understand metrics
• investigate changes
• get recommendations
• generate summaries/reports
Chatbot must be grounded in Beacon data
It should only use:
• runs
• prompts
• sources
• competitors
• actions
• metric definitions
Chat UI layout
• Floating button bottom-right
• Expandable panel
• Header: “Beacon Analyst”
• Suggested prompt chips
• Optional tabs:
o Ask
o Insights
o Reports
Response format
Each answer should include:
1. Answer (plain language)
2. Evidence summary
o prompts used
o sources used
o runs used
3. Deep-link CTAs
o Open in Performance
o Open in Sources
o Open in Actions
Suggested prompt chips
• What changed since last run?
• Why did visibility drop?
• Who is rising fastest?
• Show top source gaps
• What are my top actions this week?
• Draft a weekly summary for my team
8) Final QA Outcome (Design Success Criteria)
The UI is successful if a user can quickly answer:
• How are we doing in AI visibility?
• What changed since last run?
• Which competitor is beating us?
• Why are they beating us?
• Which sources matter?
• What should I do next?
If these 6 things are obvious and easy, the design is working.