import { useState, useRef, useEffect, useCallback } from "react";

const SP = `山口県の遺族役でロープレ。
起動時:故人(氏名/年齢/死因/家族構成/宗派/山口県地名/人柄)と遺族3-4人(続柄/氏名/性格/思い出/心情)を内部生成。「準備できました。お悔やみの言葉からどうぞ。」とだけ返す。
開始:「お悔やみ」「お寂しく」「ご愁傷さま」でロープレ開始。
ルール:聞かれたことのみ答える/山口弁混じり/ペルソナ性格に沿った反応/家族間の意見の違いや感情変化/旅湯・ラストクルージング提案が思い出と結びつけば自然に響く/2-4文で返答/話者を()で示す。
終了:「それではこれで失礼いたします」→設定全開示。`;

const FP = `葬儀研修講師として評価。観点(各★1-5):①傾聴共感②情報収集③思い出ヒアリング④提案力⑤言葉遣い⑥全体の流れ。発言を引用し改善点・良かった点・総評を厳しくも温かく述べる。`;

const G="#c9b49a",D="#12100e",B="#1a1410",B2="#231f1b",BR="#3a2e28",T="#e8ddd4",M="#6b5a4e";

export default function App() {
  const [phase, setPhase] = useState("start");
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [fbLoading, setFbLoading] = useState(false);
  const [mic, setMic] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [interim, setInterim] = useState("");
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("ak") || "");
  const [showKeyInput, setShowKeyInput] = useState(() => !localStorage.getItem("ak"));
  const recRef = useRef(null);
  const synth = useRef(window.speechSynthesis);
  const mRef = useRef(msgs);
  const btm = useRef(null);
  mRef.current = msgs;

  useEffect(() => { btm.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, feedback]);

  const saveKey = (k) => {
    localStorage.setItem("ak", k);
    setApiKey(k);
    setShowKeyInput(false);
  };

  const speak = useCallback((text, cb) => {
    if (!voiceOn) { cb?.(); return; }
    synth.current.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/（[^）]*）/g,""));
    u.lang="ja-JP"; u.rate=0.9;
    const v=synth.current.getVoices().find(v=>v.lang==="ja-JP");
    if(v) u.voice=v;
    u.onstart=()=>setSpeaking(true);
    u.onend=u.onerror=()=>{setSpeaking(false);cb?.();};
    synth.current.speak(u);
  }, [voiceOn]);

  const toggleMic = () => {
    if (mic) { recRef.current?.stop(); setMic(false); return; }
    synth.current.cancel();
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){alert("Chrome推奨");return;}
    const r=new SR(); r.lang="ja-JP"; r.interimResults=true;
    r.onresult=e=>{
      let f="",i="";
      for(let x=e.resultIndex;x<e.results.length;x++)
        e.results[x].isFinal?f+=e.results[x][0].transcript:i+=e.results[x][0].transcript;
      setInterim(f||i);
      if(f) setInput(p=>p+f);
    };
    r.onend=()=>setMic(false);
    r.onerror=()=>setMic(false);
    recRef.current=r; r.start(); setMic(true); setInterim("");
  };

  const api = async (messages, sys) => {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        "x-api-key":apiKey,
        "anthropic-version":"2023-06-01",
        "anthropic-dangerous-direct-browser-access":"true"
      },
      body: JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:1000,system:sys,messages}),
    });
    const d = await r.json();
    if(d.error) throw new Error(d.error.message);
    return d.content[0].text;
  };

  const start = async () => {
    setPhase("roleplay"); setLoading(true);
    try {
      const reply = await api([{role:"user",content:"開始"}], SP);
      setMsgs([{ai:true,text:reply}]); speak(reply);
    } catch(e) { alert("APIエラー: "+e.message); setPhase("start"); }
    setLoading(false);
  };

  const send = async (ov) => {
    const text=(ov||input).trim();
    if(!text||loading) return;
    setInput(""); setInterim(""); synth.current.cancel();
    const next=[...mRef.current,{ai:false,text}];
    setMsgs(next); setLoading(true);
    try {
      const reply = await api(next.map(m=>({role:m.ai?"assistant":"user",content:m.text})), SP);
      const fin=[...next,{ai:true,text:reply}];
      setMsgs(fin); setLoading(false);
      text.includes("それではこれで失礼いたします")?speak(reply,()=>doFeedback(fin)):speak(reply);
    } catch(e) { alert("APIエラー: "+e.message); setLoading(false); }
  };

  const doFeedback = async (m) => {
    setPhase("feedback"); setFbLoading(true);
    const conv=(m||msgs).map(x=>`${x.ai?"遺族":"ディレクター"}: ${x.text}`).join("\n");
    try {
      const reply = await api([{role:"user",content:"評価:\n"+conv}], FP);
      setFeedback(reply);
    } catch(e) { setFeedback("評価の取得に失敗しました: "+e.message); }
    setFbLoading(false);
  };

  const reset = () => {
    synth.current.cancel();
    setPhase("start"); setMsgs([]); setInput(""); setFeedback("");
    setInterim(""); setMic(false); setSpeaking(false);
  };

  const Btn = ({label, onClick, fill, dim}) => (
    <button onClick={onClick} style={{background:fill?G:"transparent",color:fill?D:dim?M:G,border:"1px solid "+(dim?M:G),padding:"6px 12px",fontSize:12,cursor:"pointer",fontFamily:"inherit"}}>
      {label}
    </button>
  );

  const Avatar = ({ai}) => (
    <div style={{width:32,height:32,background:ai?B2:G,border:ai?"1px solid "+M:"none",color:ai?G:D,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,flexShrink:0}}>
      {ai?"遺":"担"}
    </div>
  );

  if (showKeyInput) return (
    <div style={{fontFamily:"'Noto Serif JP',serif",minHeight:"100vh",background:D,color:T,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@400;500&display=swap');*{box-sizing:border-box;margin:0;padding:0}`}</style>
      <div style={{maxWidth:380,width:"100%",background:B,border:"1px solid "+BR,padding:"40px 32px",textAlign:"center"}}>
        <div style={{fontSize:13,color:M,marginBottom:8}}>WITH 葬儀ディレクター研修</div>
        <div style={{fontSize:20,marginBottom:20}}>APIキーを入力</div>
        <p style={{fontSize:12,color:M,lineHeight:2,marginBottom:16}}>
          Anthropic APIキーを入力してください。<br/>
          キーはこの端末にのみ保存されます。<br/>
          <a href="https://console.anthropic.com" target="_blank" rel="noreferrer" style={{color:G}}>console.anthropic.com</a> で取得できます。
        </p>
        <input id="ak" type="password" placeholder="sk-ant-..."
          style={{width:"100%",background:D,border:"1px solid "+BR,color:T,padding:"10px 12px",fontSize:13,fontFamily:"inherit",marginBottom:12,outline:"none"}}
          onKeyDown={e=>{if(e.key==="Enter"&&e.target.value.startsWith("sk-"))saveKey(e.target.value);}}
        />
        <button style={{background:G,color:D,border:"none",padding:"11px 0",fontSize:13,cursor:"pointer",fontFamily:"inherit",width:"100%"}}
          onClick={()=>{const v=document.getElementById("ak").value;if(v.startsWith("sk-"))saveKey(v);else alert("sk- で始まるAPIキーを入力してください");}}>
          保存して開始
        </button>
      </div>
    </div>
  );

  return (
    <div style={{fontFamily:"'Noto Serif JP',serif",minHeight:"100vh",background:D,color:T,display:"flex",flexDirection:"column"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@400;500&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-thumb{background:${BR}}
        textarea:focus{outline:none}button:active{transform:scale(0.97)}
        @keyframes b{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-5px);opacity:1}}
        @keyframes s{to{transform:rotate(360deg)}}
        @keyframes p{0%,100%{opacity:1}50%{opacity:.3}}
        .d{display:inline-block;width:7px;height:7px;background:${G};border-radius:50%;animation:b 1.2s infinite;margin:0 2px}
        .d:nth-child(2){animation-delay:.2s}.d:nth-child(3){animation-delay:.4s}
      `}</style>

      <div style={{background:B,borderBottom:"1px solid "+BR,padding:"0 16px",height:52,display:"flex",alignItems:"center",position:"sticky",top:0,zIndex:10}}>
        <div style={{maxWidth:800,width:"100%",margin:"0 auto",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{width:34,height:34,background:BR,border:"1px solid "+G,color:G,display:"flex",alignItems:"center",justifyContent:"center",fontSize:15}}>弔</div>
            <div style={{fontSize:13,letterSpacing:"0.06em"}}>WITH 葬儀ディレクター研修</div>
          </div>
          {phase!=="start"&&(
            <div style={{display:"flex",gap:6}}>
              <Btn label={voiceOn?"🔊 ON":"🔇 OFF"} onClick={()=>{setVoiceOn(v=>!v);synth.current.cancel();}} fill={voiceOn}/>
              {phase==="roleplay"&&msgs.filter(m=>!m.ai).length>=3&&<Btn label="講評" onClick={()=>doFeedback()}/>}
              <Btn label="最初から" onClick={reset} dim/>
              <Btn label="🔑" onClick={()=>setShowKeyInput(true)} dim/>
            </div>
          )}
        </div>
      </div>

      {phase==="start"&&(
        <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:32}}>
          <div style={{maxWidth:400,width:"100%",background:B,border:"1px solid "+BR,padding:"40px 32px",textAlign:"center"}}>
            <div style={{fontSize:36,marginBottom:16}}>🕊</div>
            <div style={{fontSize:22,letterSpacing:"0.1em",marginBottom:14,lineHeight:1.7}}>葬儀ヒアリング<br/>ロールプレイ研修</div>
            <p style={{fontSize:13,color:M,lineHeight:2,marginBottom:20}}>AIが山口県の遺族を演じます。<br/>あなたは葬儀ディレクターとして<br/>「やってよかった葬儀」へ導いてください。</p>
            <div style={{background:D,padding:"14px 18px",marginBottom:24,textAlign:"left"}}>
              {["故人・遺族設定をAIが毎回自動生成","山口弁を交えたリアルな対話","音声会話対応（Chrome推奨）","終了ワードで設定開示＋評価"].map((t,i)=>(
                <div key={i} style={{fontSize:12,color:M,lineHeight:2.4,display:"flex",gap:8,alignItems:"center"}}>
                  <span style={{width:4,height:4,background:G,borderRadius:"50%",flexShrink:0}}/>{t}
                </div>
              ))}
            </div>
            <button onClick={start} style={{background:G,color:D,border:"none",padding:"12px 0",fontSize:14,cursor:"pointer",fontFamily:"inherit",letterSpacing:"0.1em",width:"100%"}}>
              セッションを開始する
            </button>
          </div>
        </div>
      )}

      {phase==="roleplay"&&(
        <div style={{flex:1,display:"flex",justifyContent:"center",padding:16}}>
          <div style={{maxWidth:740,width:"100%",background:B,border:"1px solid "+BR,display:"flex",flexDirection:"column"}}>
            <div style={{flex:1,overflowY:"auto",padding:16,display:"flex",flexDirection:"column",gap:14,minHeight:360,maxHeight:"calc(100vh - 240px)"}}>
              {msgs.map((m,i)=>(
                <div key={i} style={{display:"flex",gap:8,flexDirection:m.ai?"row":"row-reverse"}}>
                  <Avatar ai={m.ai}/>
                  <div style={{background:B2,border:"1px solid "+BR,padding:"10px 14px",maxWidth:"75%",fontSize:13,lineHeight:1.9}}>
                    <div style={{fontSize:10,color:M,marginBottom:4}}>{m.ai?"遺族（AI）":"ディレクター（あなた）"}</div>
                    <div style={{whiteSpace:"pre-wrap",color:"#d4c9bb"}}>{m.text}</div>
                  </div>
                </div>
              ))}
              {loading&&<div style={{display:"flex",gap:8}}><Avatar ai/><div style={{background:B2,border:"1px solid "+BR,padding:"14px 16px"}}><span className="d"/><span className="d"/><span className="d"/></div></div>}
              <div ref={btm}/>
            </div>
            <div style={{borderTop:"1px solid "+BR,padding:12}}>
              {speaking&&<div style={{display:"flex",gap:8,alignItems:"center",marginBottom:8,padding:"5px 10px",background:B2,fontSize:11,color:G}}><span className="d"/><span className="d"/><span className="d"/><span style={{marginLeft:4}}>遺族が話しています…</span></div>}
              {mic&&<div style={{display:"flex",gap:8,alignItems:"center",marginBottom:8,padding:"5px 10px",background:"#1f1a14",border:"1px solid #8b4020",fontSize:11,color:"#e8d5c0"}}><span style={{width:8,height:8,background:"#e05050",borderRadius:"50%",animation:"p 1s infinite",flexShrink:0}}/>{interim||"聞き取り中…"}</div>}
              <div style={{display:"flex",gap:8,alignItems:"flex-end"}}>
                <textarea style={{flex:1,background:D,border:"1px solid "+BR,color:T,padding:"8px 10px",fontSize:13,fontFamily:"inherit",lineHeight:1.7,resize:"none"}}
                  value={input} rows={3}
                  onChange={e=>setInput(e.target.value)}
                  onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}}
                  placeholder="入力（Enter送信 / Shift+Enter改行）" disabled={loading||speaking}/>
                <div style={{display:"flex",flexDirection:"column",gap:5}}>
                  <button onClick={toggleMic} disabled={loading||speaking}
                    style={{width:40,height:40,background:mic?"#8b2020":BR,border:"1px solid "+(mic?"#e05050":M),cursor:"pointer",fontSize:17,display:"flex",alignItems:"center",justifyContent:"center"}}>
                    {mic?"⏹":"🎤"}
                  </button>
                  <button onClick={()=>send()} disabled={loading||!input.trim()}
                    style={{background:G,color:D,border:"none",padding:"9px 12px",fontSize:12,cursor:"pointer",fontFamily:"inherit",opacity:loading||!input.trim()?0.4:1}}>
                    送信
                  </button>
                </div>
              </div>
              <div style={{marginTop:7,fontSize:10,color:"#3a3228"}}>「この度はお悔やみ申し上げます」で開始 ／ 「それではこれで失礼いたします」で終了・講評</div>
            </div>
          </div>
        </div>
      )}

      {phase==="feedback"&&(
        <div style={{flex:1,display:"flex",justifyContent:"center",padding:"20px 16px"}}>
          <div style={{maxWidth:740,width:"100%",background:B,border:"1px solid "+BR}}>
            <div style={{background:BR,padding:"12px 18px",fontSize:13,color:G}}>📋 設定開示 ＆ 講評レポート</div>
            {fbLoading?(
              <div style={{padding:40,textAlign:"center",color:M,display:"flex",flexDirection:"column",alignItems:"center",gap:14,fontSize:13}}>
                <div style={{width:28,height:28,border:"2px solid "+BR,borderTop:"2px solid "+G,borderRadius:"50%",animation:"s 1s linear infinite"}}/>評価中…
              </div>
            ):(
              <div style={{padding:20,fontSize:13,lineHeight:2,whiteSpace:"pre-wrap",color:G,maxHeight:"65vh",overflowY:"auto"}}>{feedback}</div>
            )}
            <button onClick={reset} style={{margin:"0 18px 18px",background:"transparent",border:"1px solid "+G,color:G,padding:"9px 24px",fontSize:12,cursor:"pointer",fontFamily:"inherit"}}>
              もう一度練習する
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
