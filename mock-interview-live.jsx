import { useState, useRef, useEffect, useCallback } from "react";

// ===== QUESTION SEEDS (AI will use these as starting points) =====
const QUESTION_SEEDS = {
  sql: [
    "Given tables `orders`(order_id, user_id, order_date, amount) and `users`(user_id, signup_date, country), find the top 5 countries by average order value in the last 90 days, only including countries with 100+ orders.",
    "Table `logins`(user_id, login_date). Find users who logged in for 5+ consecutive days. Show the user and their longest streak.",
    "Tables: `events`(user_id, event_type, event_time) where event_type in ('view','add_to_cart','purchase'). Build a conversion funnel showing drop-off rates at each step.",
    "Table `employees`(id, name, salary, department_id, manager_id). Find departments where the average salary exceeds the company-wide average. Also show how many employees earn above their department average.",
    "Table `transactions`(user_id, transaction_date, amount). For each user, calculate their month-over-month revenue growth rate. Flag users with 3+ consecutive months of declining revenue.",
    "Tables: `friendships`(user1_id, user2_id), `users`(user_id, name, city). Find pairs of users in the same city who have 3+ mutual friends but are NOT directly friends.",
  ],
  python: [
    "Write a function that takes a DataFrame of stock prices (date, ticker, close_price) and calculates the Sharpe ratio for each ticker over the past year. Assume risk-free rate = 0.04.",
    "Given a DataFrame with clickstream data (user_id, page, timestamp), write code to sessionize the data (new session after 30min gap) and find the most common user journey (sequence of first 3 pages).",
    "Write a function to detect anomalies in a time series using the Z-score method with a rolling window. Return dates and values of anomalies.",
    "Implement a simple recommendation engine: given a user-item interaction matrix (DataFrame), use cosine similarity to recommend the top 5 items for a given user.",
    "Write a data pipeline that reads a messy CSV (mixed types, missing values, duplicates, inconsistent date formats), cleans it, and outputs a summary report.",
  ],
  stats: [
    "You run an A/B test for a new checkout flow. Test shows 3.2% conversion vs 3.0% control, p-value=0.08. Sample size is 50K per group. Your PM wants to launch. What do you advise? Walk through your reasoning step by step.",
    "You're designing an A/B test for a new subscription pricing page. Walk me through: hypothesis, metrics, sample size calculation, randomization strategy, and analysis plan.",
    "Your A/B test shows the new feature improves engagement for power users (+15%) but hurts casual users (-5%). Overall metric is flat. What do you do?",
    "Explain how you would use propensity score matching to evaluate a marketing campaign that wasn't randomly assigned. What are the assumptions and limitations?",
    "DAU dropped 5% week over week. Walk me through your investigation framework. What data would you look at, in what order?",
  ],
  behavioral: [
    "Tell me about a time when you had to communicate complex technical findings to non-technical stakeholders. How did you make it understandable?",
    "Describe a situation where your data analysis contradicted what the team expected. How did you handle it?",
    "Tell me about a time when you had to make a decision with incomplete data. What was your approach?",
    "Give me an example of when you had to push back on a request from a senior stakeholder. What happened?",
    "Tell me about your most impactful data project. What made it successful?",
  ],
  product: [
    "Instagram Reels engagement is declining among 18-24 year olds. How would you investigate and what would you recommend?",
    "How would you measure the success of a new 'Save for Later' feature on an e-commerce app? Define the metrics framework.",
    "Uber rider cancellation rates are increasing. How would you diagnose the problem and propose solutions?",
    "Should Spotify add a 'Dislike' button? How would you think about this product decision using data?",
    "Google Maps wants to redesign its home screen. How would you decide what content to show? What would you measure?",
    "You're a DS at Netflix. How would you design an experiment to test a new recommendation algorithm? What metrics matter?",
  ],
};

const CATEGORIES = [
  { id: "sql", label: "SQL", icon: "🗄️", desc: "Write real queries, get feedback" },
  { id: "python", label: "Python", icon: "🐍", desc: "Code solutions with live editor" },
  { id: "stats", label: "Stats & A/B Testing", icon: "📊", desc: "Reason through experiments" },
  { id: "behavioral", label: "Behavioral", icon: "💬", desc: "Practice STAR stories" },
  { id: "product", label: "Product Sense", icon: "🧩", desc: "Metrics & product thinking" },
];

const DIFFICULTY = [
  { id: "junior", label: "Junior", desc: "0-2 yrs" },
  { id: "mid", label: "Mid-Level", desc: "3-5 yrs" },
  { id: "senior", label: "Senior", desc: "5+ yrs" },
];

const SYSTEM_PROMPT = (cat, diff) => {
  const catContext = {
    sql: "You are conducting a SQL interview. Present table schemas clearly. After the candidate writes SQL, evaluate: correctness, efficiency, edge cases, style.",
    python: "You are conducting a Python/data coding interview. Present clear requirements with sample data. After code submission, evaluate: correctness, Pythonic style, efficiency, edge cases.",
    stats: "You are conducting a Statistics & A/B Testing interview. Present real-world scenarios. Evaluate statistical reasoning, methodology choice, and practical recommendations.",
    behavioral: "You are conducting a behavioral interview. Ask STAR-format questions. Evaluate: structure, specificity, impact quantification, leadership signals.",
    product: "You are conducting a Product Sense interview. Present product scenarios. Evaluate: structured framework, metric selection, data-driven reasoning, creativity.",
  };

  return `You are a senior interviewer at a top tech company (Apple, Google, Meta). ${catContext[cat]}

DIFFICULTY: ${diff} (${diff === 'junior' ? '0-2 years experience' : diff === 'mid' ? '3-5 years' : '5+ years, expect depth'})

RULES:
- Ask ONE question at a time
- Be concise — no more than 200 words per response
- After candidate answers: give honest score X/10, specific feedback (what was good, what to improve), then ask "Ready for the next question?"
- If the answer is incomplete, ask a targeted follow-up instead of moving on
- Be encouraging but direct about mistakes
- For code questions: if the code has bugs, point them out specifically
- Use markdown formatting: **bold** for emphasis, \`code\` for inline code, \`\`\` for code blocks`;
};

// ===== Simple Syntax Highlighter =====
function highlightCode(code, lang) {
  if (!code) return "";
  let html = code
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/(--.*$)/gm, '<span style="color:#7aa394;font-style:italic">$1</span>')
    .replace(/(#.*$)/gm, '<span style="color:#7aa394;font-style:italic">$1</span>')
    .replace(/\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP BY|ORDER BY|HAVING|LIMIT|DISTINCT|AS|AND|OR|NOT|IN|BETWEEN|LIKE|IS|NULL|COUNT|SUM|AVG|MAX|MIN|CASE|WHEN|THEN|ELSE|END|WITH|UNION|ALL|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|INDEX|TABLE|INTO|VALUES|SET|EXISTS|OVER|PARTITION BY|ROW_NUMBER|RANK|DENSE_RANK|LEAD|LAG|ROWS|RANGE|UNBOUNDED|PRECEDING|FOLLOWING|CURRENT ROW|CTE|RECURSIVE|NULLIF|COALESCE|CAST|INTERVAL|DATE_TRUNC|EXTRACT)\b/gi,
      '<span style="color:#3fb88e;font-weight:600">$1</span>')
    .replace(/\b(import|from|def|return|class|if|elif|else|for|while|in|not|and|or|is|None|True|False|try|except|finally|with|as|lambda|yield|raise|pass|break|continue|print|self|async|await)\b/g,
      '<span style="color:#3fb88e;font-weight:600">$1</span>')
    .replace(/\b(pd|np|df|plt|sns|math|re|os|sys|json|csv|datetime)\b/g,
      '<span style="color:#e8a735">$1</span>')
    .replace(/(["'])(?:(?=(\\?))\2.)*?\1/g,
      '<span style="color:#e55a5a">$&</span>')
    .replace(/\b(\d+\.?\d*)\b/g,
      '<span style="color:#d4a843">$1</span>');
  return html;
}

// ===== Components =====
function TypingDots() {
  return (
    <div style={{ display: "flex", gap: 4, padding: "12px 16px", alignItems: "center" }}>
      {[0,1,2].map(i => (
        <div key={i} style={{
          width: 8, height: 8, borderRadius: "50%", background: "#3fb88e",
          animation: `bounce .6s ${i*.15}s infinite alternate`,
        }} />
      ))}
      <span style={{ fontSize: ".8rem", color: "#7aa394", marginLeft: 6 }}>Interviewer is thinking...</span>
    </div>
  );
}

function MessageBubble({ role, content }) {
  const isUser = role === "user";
  const hasCode = content.includes("```");

  const renderContent = (text) => {
    if (!hasCode && !isUser) {
      return text.split(/(\*\*.*?\*\*)/g).map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        return <span key={i}>{part}</span>;
      });
    }

    // Parse code blocks
    const parts = text.split(/(```[\s\S]*?```)/g);
    return parts.map((part, i) => {
      if (part.startsWith("```")) {
        const lines = part.slice(3, -3);
        const firstNewline = lines.indexOf("\n");
        const lang = firstNewline > 0 ? lines.slice(0, firstNewline).trim() : "";
        const code = firstNewline > 0 ? lines.slice(firstNewline + 1) : lines;
        return (
          <pre key={i} style={{
            background: "#0d1f17", color: "#e0ede7", padding: "1rem",
            borderRadius: 10, fontSize: ".8rem", lineHeight: 1.6,
            overflowX: "auto", margin: ".5rem 0", fontFamily: "'JetBrains Mono',monospace",
          }} dangerouslySetInnerHTML={{ __html: highlightCode(code, lang) }} />
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div style={{
      display: "flex", justifyContent: isUser ? "flex-end" : "flex-start",
      marginBottom: 12, animation: "fadeIn .3s ease",
    }}>
      {!isUser && (
        <div style={{
          width: 32, height: 32, borderRadius: "50%",
          background: "linear-gradient(135deg,#3fb88e,#6dcead)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: ".85rem", marginRight: 8, flexShrink: 0, marginTop: 4,
        }}>🎯</div>
      )}
      <div style={{
        maxWidth: "82%", padding: "12px 16px",
        borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
        background: isUser ? "linear-gradient(135deg,#3fb88e,#6dcead)" : "#fff",
        color: isUser ? "#fff" : "#1a3c34",
        fontSize: ".88rem", lineHeight: 1.7,
        boxShadow: isUser ? "0 2px 12px rgba(63,184,142,.2)" : "0 2px 8px rgba(0,0,0,.05)",
        border: isUser ? "none" : "1px solid #c8eddb",
        whiteSpace: "pre-wrap", wordBreak: "break-word",
      }}>
        {renderContent(content)}
      </div>
    </div>
  );
}

function CodeEditor({ value, onChange, lang }) {
  const textareaRef = useRef(null);
  const preRef = useRef(null);

  const syncScroll = () => {
    if (preRef.current && textareaRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  return (
    <div style={{ position: "relative", borderRadius: 12, overflow: "hidden", border: "1.5px solid #c8eddb", background: "#0d1f17" }}>
      {/* Header bar */}
      <div style={{
        background: "#142a1f", padding: ".5rem 1rem",
        display: "flex", justifyContent: "space-between", alignItems: "center",
        borderBottom: "1px solid #1e3a2d",
      }}>
        <div style={{ display: "flex", gap: 6 }}>
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#e55a5a" }} />
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#e8a735" }} />
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#3fb88e" }} />
        </div>
        <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: ".65rem", color: "#5a8a72", textTransform: "uppercase", letterSpacing: 1 }}>
          {lang === "sql" ? "SQL Editor" : "Python Editor"}
        </span>
      </div>

      <div style={{ position: "relative", minHeight: 180 }}>
        {/* Highlighted layer */}
        <pre ref={preRef} aria-hidden="true" style={{
          position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
          margin: 0, padding: "1rem", fontFamily: "'JetBrains Mono',monospace",
          fontSize: ".82rem", lineHeight: 1.7, color: "#e0ede7",
          overflow: "auto", pointerEvents: "none", whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }} dangerouslySetInnerHTML={{ __html: highlightCode(value || " ", lang) }} />

        {/* Actual textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={e => onChange(e.target.value)}
          onScroll={syncScroll}
          spellCheck={false}
          placeholder={lang === "sql" ? "-- Write your SQL here..." : "# Write your Python here..."}
          style={{
            position: "relative", width: "100%", minHeight: 180,
            padding: "1rem", fontFamily: "'JetBrains Mono',monospace",
            fontSize: ".82rem", lineHeight: 1.7,
            background: "transparent", color: "transparent", caretColor: "#3fb88e",
            border: "none", outline: "none", resize: "vertical",
            whiteSpace: "pre-wrap", wordBreak: "break-word",
          }}
        />
      </div>
    </div>
  );
}

// ===== Main App =====
export default function MockInterview() {
  const [screen, setScreen] = useState("home");
  const [category, setCategory] = useState(null);
  const [difficulty, setDifficulty] = useState(null);
  const [messages, setMessages] = useState([]);
  const [textInput, setTextInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [score, setScore] = useState({ total: 0, count: 0 });
  const [inputMode, setInputMode] = useState("text"); // "text" or "code"
  const [questionNum, setQuestionNum] = useState(0);
  const chatEndRef = useRef(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  const needsCodeEditor = category === "sql" || category === "python";

  const callAPI = async (msgs) => {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1200,
        system: SYSTEM_PROMPT(category, difficulty),
        messages: msgs.map(m => ({ role: m.role, content: m.content })),
      }),
    });
    const data = await res.json();
    return data.content?.map(b => b.text || "").join("") || "Could you try that again?";
  };

  const startInterview = async (cat, diff) => {
    setCategory(cat);
    setDifficulty(diff);
    setMessages([]);
    setScore({ total: 0, count: 0 });
    setCodeInput("");
    setTextInput("");
    setQuestionNum(1);
    setInputMode(cat === "sql" || cat === "python" ? "code" : "text");
    setScreen("chat");
    setLoading(true);

    const seed = QUESTION_SEEDS[cat][Math.floor(Math.random() * QUESTION_SEEDS[cat].length)];

    try {
      const initMsgs = [{ role: "user", content: `I'm ready for my ${cat} interview. Start with a ${diff}-level question. Here's a topic to base it on (but rephrase in your own way): "${seed}"` }];
      const reply = await callAPI(initMsgs);
      setMessages([
        { role: "user", content: "Ready for my interview!" },
        { role: "assistant", content: reply },
      ]);
    } catch (e) {
      setMessages([
        { role: "user", content: "Ready!" },
        { role: "assistant", content: "Welcome! Let's begin your mock interview. (If you see this, try refreshing the page.)" },
      ]);
    }
    setLoading(false);
  };

  const sendMessage = async () => {
    const isCode = inputMode === "code" && codeInput.trim();
    const isText = inputMode === "text" && textInput.trim();
    if ((!isCode && !isText) || loading) return;

    let userContent;
    if (isCode) {
      const lang = category === "sql" ? "sql" : "python";
      userContent = `Here's my ${lang} solution:\n\`\`\`${lang}\n${codeInput.trim()}\n\`\`\``;
    } else {
      userContent = textInput.trim();
    }

    setTextInput("");
    // Don't clear code so user can iterate
    const newMsgs = [...messages, { role: "user", content: userContent }];
    setMessages(newMsgs);
    setLoading(true);

    try {
      const reply = await callAPI(newMsgs);
      setMessages([...newMsgs, { role: "assistant", content: reply }]);
      const scoreMatch = reply.match(/(\d+)\s*\/\s*10/);
      if (scoreMatch) {
        setScore(prev => ({ total: prev.total + parseInt(scoreMatch[1]), count: prev.count + 1 }));
        setQuestionNum(prev => prev + 1);
      }
    } catch (e) {
      setMessages([...newMsgs, { role: "assistant", content: "Connection issue. Please try sending again." }]);
    }
    setLoading(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && inputMode === "text") {
      e.preventDefault();
      sendMessage();
    }
  };

  // ====== HOME ======
  if (screen === "home") {
    return (
      <div style={{ minHeight: "100vh", background: "#f0faf6", fontFamily: "'DM Sans',sans-serif" }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&family=DM+Sans:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
          @keyframes fadeIn { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:translateY(0) } }
          @keyframes bounce { to { transform:translateY(-4px) } }
        `}</style>

        {/* Hero */}
        <div style={{
          background: "linear-gradient(160deg,#3fb88e,#6dcead,#a8e6cf)",
          padding: "3rem 2rem 2.5rem", textAlign: "center", position: "relative", overflow: "hidden",
        }}>
          <div style={{ position: "absolute", inset: 0, opacity: .05, backgroundImage: "linear-gradient(rgba(0,0,0,.15) 1px,transparent 1px),linear-gradient(90deg,rgba(0,0,0,.15) 1px,transparent 1px)", backgroundSize: "40px 40px" }} />
          <div style={{ position: "relative" }}>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: ".7rem", letterSpacing: 4, textTransform: "uppercase", color: "#1a3c34", marginBottom: ".8rem" }}>🎯 AI-Powered</div>
            <h1 style={{ fontFamily: "'Playfair Display',serif", fontSize: "clamp(1.8rem,4vw,2.6rem)", color: "#1a3c34", fontWeight: 700, margin: "0 0 .5rem" }}>Mock Interview</h1>
            <p style={{ color: "#2d6b54", fontSize: ".95rem", fontWeight: 300, maxWidth: 480, margin: "0 auto" }}>
              Real-time AI interviewer · Code editor · Instant feedback
            </p>
          </div>
        </div>

        <div style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1.5rem" }}>
          {/* Categories */}
          <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: ".65rem", letterSpacing: 3, textTransform: "uppercase", color: "#2e9e72", marginBottom: ".4rem" }}>Step 1</div>
          <h2 style={{ fontFamily: "'Playfair Display',serif", fontSize: "1.3rem", color: "#1a3c34", marginBottom: "1rem" }}>Choose Category</h2>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: ".8rem", marginBottom: "2rem" }}>
            {CATEGORIES.map((cat, i) => (
              <button key={cat.id} onClick={() => setCategory(cat.id)} style={{
                background: category === cat.id ? "linear-gradient(135deg,#3fb88e,#6dcead)" : "#fff",
                border: `1.5px solid ${category === cat.id ? "#3fb88e" : "#c8eddb"}`,
                borderRadius: 12, padding: "1rem .8rem", cursor: "pointer",
                textAlign: "center", transition: "all .2s",
                boxShadow: category === cat.id ? "0 4px 15px rgba(63,184,142,.2)" : "0 1px 4px rgba(0,0,0,.04)",
                animation: `fadeIn .3s ${i * .05}s both`,
              }}>
                <div style={{ fontSize: "1.3rem", marginBottom: ".3rem" }}>{cat.icon}</div>
                <div style={{ fontWeight: 600, fontSize: ".82rem", color: category === cat.id ? "#fff" : "#1a3c34" }}>{cat.label}</div>
                <div style={{ fontSize: ".65rem", marginTop: 2, color: category === cat.id ? "rgba(255,255,255,.8)" : "#7aa394", lineHeight: 1.4 }}>{cat.desc}</div>
              </button>
            ))}
          </div>

          {/* Difficulty */}
          {category && (
            <div style={{ animation: "fadeIn .3s ease" }}>
              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: ".65rem", letterSpacing: 3, textTransform: "uppercase", color: "#2e9e72", marginBottom: ".4rem" }}>Step 2</div>
              <h2 style={{ fontFamily: "'Playfair Display',serif", fontSize: "1.3rem", color: "#1a3c34", marginBottom: "1rem" }}>Difficulty</h2>
              <div style={{ display: "flex", gap: ".8rem", marginBottom: "2rem" }}>
                {DIFFICULTY.map(d => (
                  <button key={d.id} onClick={() => setDifficulty(d.id)} style={{
                    flex: 1, padding: ".9rem", borderRadius: 12, cursor: "pointer",
                    background: difficulty === d.id ? "linear-gradient(135deg,#3fb88e,#6dcead)" : "#fff",
                    border: `1.5px solid ${difficulty === d.id ? "#3fb88e" : "#c8eddb"}`,
                    transition: "all .2s",
                  }}>
                    <div style={{ fontWeight: 600, fontSize: ".9rem", color: difficulty === d.id ? "#fff" : "#1a3c34" }}>{d.label}</div>
                    <div style={{ fontSize: ".7rem", marginTop: 2, color: difficulty === d.id ? "rgba(255,255,255,.8)" : "#7aa394" }}>{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Start */}
          {category && difficulty && (
            <button onClick={() => startInterview(category, difficulty)} style={{
              width: "100%", padding: "1rem", borderRadius: 100, border: "none",
              background: "#1a3c34", color: "#fff", fontSize: "1rem", fontWeight: 600,
              fontFamily: "'DM Sans',sans-serif", cursor: "pointer",
              boxShadow: "0 6px 20px rgba(26,60,52,.2)", transition: "all .3s",
              animation: "fadeIn .3s ease",
            }}
            onMouseEnter={e => { e.target.style.transform = "translateY(-2px)"; }}
            onMouseLeave={e => { e.target.style.transform = "translateY(0)"; }}
            >
              Start Interview →
            </button>
          )}
        </div>
      </div>
    );
  }

  // ====== CHAT ======
  const catInfo = CATEGORIES.find(c => c.id === category);
  const diffInfo = DIFFICULTY.find(d => d.id === difficulty);
  const avgScore = score.count > 0 ? (score.total / score.count).toFixed(1) : null;

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", fontFamily: "'DM Sans',sans-serif", background: "#f0faf6" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&family=DM+Sans:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
        @keyframes fadeIn { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:translateY(0) } }
        @keyframes bounce { to { transform:translateY(-4px) } }
        textarea:focus, textarea:active { outline:none !important; }
      `}</style>

      {/* Top Bar */}
      <div style={{
        background: "#fff", borderBottom: "1px solid #c8eddb",
        padding: ".7rem 1rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: ".7rem" }}>
          <button onClick={() => setScreen("home")} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.1rem", color: "#7aa394" }}>←</button>
          <div>
            <div style={{ fontWeight: 600, fontSize: ".85rem", color: "#1a3c34" }}>{catInfo?.icon} {catInfo?.label}</div>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: ".6rem", color: "#7aa394" }}>
              {diffInfo?.label} · Q{questionNum}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: ".5rem" }}>
          {avgScore && (
            <div style={{
              background: "linear-gradient(135deg,#3fb88e,#6dcead)", color: "#fff",
              padding: ".25rem .7rem", borderRadius: 100, fontSize: ".72rem", fontWeight: 600,
            }}>Avg: {avgScore}/10</div>
          )}
          <button onClick={() => startInterview(category, difficulty)} style={{
            background: "#e8f5ee", border: "none", borderRadius: 8,
            padding: ".35rem .7rem", cursor: "pointer", fontSize: ".72rem",
            color: "#2e9e72", fontWeight: 600, fontFamily: "'DM Sans',sans-serif",
          }}>New Session</button>
        </div>
      </div>

      {/* Messages */}
      <div style={{
        flex: 1, overflowY: "auto", padding: "1rem",
        background: "linear-gradient(180deg,#f0faf6,#f4fcf8)",
      }}>
        {messages.slice(1).map((msg, i) => (
          <MessageBubble key={i} role={msg.role} content={msg.content} />
        ))}
        {loading && <TypingDots />}
        <div ref={chatEndRef} />
      </div>

      {/* Input Area */}
      <div style={{
        background: "#fff", borderTop: "1px solid #c8eddb",
        padding: ".8rem 1rem", flexShrink: 0,
      }}>
        {/* Mode toggle for code categories */}
        {needsCodeEditor && (
          <div style={{ display: "flex", gap: ".3rem", marginBottom: ".6rem" }}>
            <button onClick={() => setInputMode("code")} style={{
              padding: ".35rem .9rem", borderRadius: 8, border: "none", cursor: "pointer",
              fontSize: ".75rem", fontWeight: 600, fontFamily: "'JetBrains Mono',monospace",
              background: inputMode === "code" ? "#1a3c34" : "#e8f5ee",
              color: inputMode === "code" ? "#fff" : "#2e9e72",
            }}>{"</>"} Code</button>
            <button onClick={() => setInputMode("text")} style={{
              padding: ".35rem .9rem", borderRadius: 8, border: "none", cursor: "pointer",
              fontSize: ".75rem", fontWeight: 600, fontFamily: "'DM Sans',sans-serif",
              background: inputMode === "text" ? "#1a3c34" : "#e8f5ee",
              color: inputMode === "text" ? "#fff" : "#2e9e72",
            }}>💬 Text</button>
          </div>
        )}

        {inputMode === "code" && needsCodeEditor ? (
          <div>
            <CodeEditor value={codeInput} onChange={setCodeInput} lang={category} />
            <button onClick={sendMessage} disabled={loading || !codeInput.trim()} style={{
              width: "100%", marginTop: ".6rem", padding: ".7rem",
              borderRadius: 10, border: "none",
              background: loading || !codeInput.trim() ? "#c8eddb" : "linear-gradient(135deg,#3fb88e,#6dcead)",
              color: "#fff", fontSize: ".88rem", fontWeight: 600, cursor: loading || !codeInput.trim() ? "not-allowed" : "pointer",
              fontFamily: "'DM Sans',sans-serif",
              boxShadow: loading || !codeInput.trim() ? "none" : "0 3px 12px rgba(63,184,142,.2)",
            }}>
              {loading ? "Evaluating..." : "▶ Submit Code"}
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: ".5rem", alignItems: "flex-end" }}>
            <textarea
              value={textInput}
              onChange={e => setTextInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your answer... (Enter to send, Shift+Enter for new line)"
              rows={3}
              style={{
                flex: 1, padding: ".8rem 1rem", borderRadius: 12,
                border: "1.5px solid #c8eddb", fontSize: ".88rem",
                fontFamily: "'DM Sans',sans-serif", resize: "vertical",
                lineHeight: 1.6, color: "#1a3c34", background: "#f4fcf8",
                minHeight: 80,
              }}
            />
            <button onClick={sendMessage} disabled={loading || !textInput.trim()} style={{
              width: 44, height: 44, borderRadius: 12, border: "none",
              background: loading || !textInput.trim() ? "#c8eddb" : "#1a3c34",
              color: "#fff", fontSize: "1.1rem",
              cursor: loading || !textInput.trim() ? "not-allowed" : "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}>→</button>
          </div>
        )}

        <div style={{
          textAlign: "center", marginTop: ".4rem",
          fontFamily: "'JetBrains Mono',monospace", fontSize: ".58rem", color: "#9cc5b3",
        }}>
          {needsCodeEditor ? "Toggle Code/Text mode above · AI evaluates your solution" : "Enter to send · AI gives score & feedback"}
        </div>
      </div>
    </div>
  );
}
