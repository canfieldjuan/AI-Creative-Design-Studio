import { useEffect, useMemo, useRef, useState } from "react";

import {
  startConversation,
  sendMessage,
  uploadFile as apiUploadFile,
  processNaturalLanguage,
} from "./api";
import configLoader from "./configLoader";
import MediaBilling from "./components/billing/MediaBilling.jsx";
import "./App.css";

/** ---------- Small UI helpers ---------- */
function Toast({ text, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className="toast">
      {text}
      <button onClick={onClose} className="toast-close">×</button>
    </div>
  );
}

function JsonViewer({ data }) {
  const [open, setOpen] = useState(true);
  const pretty =
    typeof data === "string" ? data : JSON.stringify(data, null, 2);
  return (
    <div className="json-viewer">
      <div className="json-header">
        <button className="toggle" onClick={() => setOpen(!open)}>
          {open ? "▾" : "▸"} JSON
        </button>
      </div>
      {open && (
        <pre className="json-pre">
          <code>{pretty}</code>
        </pre>
      )}
    </div>
  );
}

function ImageMessage({ generation_id, image_url }) {
  const [imageError, setImageError] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const artifactPath = (image_url || "").replace(/\\/g, "/");
  const imageUrl = `http://localhost:8401/artifacts/${artifactPath}`;

  const handleDownload = () => {
    try {
      const a = document.createElement("a");
      a.href = imageUrl;
      a.download = `generated_image_${generation_id}.png`;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      console.error("[ImageMessage] download error", e);
    }
  };

  const handleCopy = async () => {
    try {
      const resp = await fetch(imageUrl);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(imageUrl);
      } else {
        throw new Error("Clipboard API not supported");
      }
    } catch (e) {
      console.error("[ImageMessage] copy error", e);
    }
  };

  return (
    <div className="image-response">
      <div className="image-preview-container">
        {imageLoading && <div className="image-loading">Loading preview...</div>}
        {!imageError && (
          <img
            src={imageUrl}
            alt="Generated"
            className="image-preview"
            onLoad={() => setImageLoading(false)}
            onError={() => {
              setImageError(true);
              setImageLoading(false);
            }}
            style={{ display: imageLoading ? "none" : "block" }}
          />
        )}
        {imageError && (
          <div className="image-error">Preview unavailable — ID: {generation_id}</div>
        )}
      </div>
      <div className="image-actions">
        <button className="action-btn copy-btn" onClick={handleCopy}>Copy</button>
        <button className="action-btn download-btn" onClick={handleDownload}>Get</button>
      </div>
    </div>
  );
}

// Typing dots indicator component
function TypingIndicator() {
  return (
    <div className="typing-indicator" aria-live="polite" aria-label="Assistant is typing">
      <span></span>
      <span></span>
      <span></span>
    </div>
  );
}

function Sidebar({ isOpen, onToggle, conversations, onSelectConversation, currentConvId, onNewConversation, onAddCredits, onUpgradePlan, credits }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const filteredConversations = conversations.filter(conv => 
    conv.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleConversationClick = (convId) => {
    console.log("[Sidebar] Conversation selected:", convId);
    if (onSelectConversation) onSelectConversation(convId);
  };

  const toggleMenu = () => setMenuOpen((s) => !s);

  return (
    <div className={`sidebar ${isOpen ? 'sidebar-open' : 'sidebar-collapsed'}`}>
      <div className="sidebar-header">
        <button className="toggle-btn" onClick={onToggle} aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}>
          <svg className={`toggle-icon ${isOpen ? '' : 'rotated'}`} width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {isOpen && <h3>Menu</h3>}
      </div>
      {isOpen && (
        <div className="sidebar-content">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <button className="new-conversation-btn" onClick={onNewConversation}>New Chat</button>
          </div>
          <input
            type="text"
            placeholder="Search conversations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
          <div className="conversations-list">
            {filteredConversations.map(conv => (
              <div
                key={conv.id}
                className={`conversation-item ${currentConvId === conv.id ? 'active' : ''}`}
                onClick={() => handleConversationClick(conv.id)}
              >
                <span className="conversation-title">{conv.title}</span>
                <small className="conversation-date">{conv.lastMessage}</small>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Footer outside of content so it remains pinned to bottom */}
      <div className="sidebar-footer">
        <div className="settings-dropdown" onBlur={() => setMenuOpen(false)} tabIndex={0}>
          <button className="settings-btn" onClick={toggleMenu} aria-haspopup="true" aria-expanded={menuOpen} aria-label="Open settings menu">
            <span>Settings</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          </button>
          {menuOpen && (
            <div className="dropdown-menu" role="menu">
              <button className="menu-item" onClick={() => { setMenuOpen(false); if (onAddCredits) onAddCredits(); }}>Add Credits</button>
              <button className="menu-item" onClick={() => { setMenuOpen(false); if (onUpgradePlan) onUpgradePlan(); }}>Upgrade Plan</button>
            </div>
          )}
          <div className="credits-inline">Credits: {credits}</div>
        </div>
      </div>
    </div>
  );
}

function TutorialSystem({ isOpen, onClose, currentTutorial, config }) {
  const [activeSection, setActiveSection] = useState(currentTutorial || "video");
  const [progress, setProgress] = useState(0);

  const tutorials = useMemo(() => {
    const tutorialMap = {};
    const sections = config?.features?.tutorials?.sections;
    if (Array.isArray(sections) && sections.length > 0) {
      sections.forEach((section) => {
        tutorialMap[section.id] = {
          title: section.title || section.id,
          icon: section.icon || "✨",
          steps: section.steps || 1,
        };
      });
      return tutorialMap;
    }

    // fallback defaults
    tutorialMap.video = { title: "Video Workflows", icon: "🎬", steps: 3 };
    tutorialMap.image = { title: "Image Generation", icon: "🖼️", steps: 4 };
    tutorialMap.general = { title: "Getting Started", icon: "✨", steps: 2 };
    return tutorialMap;
  }, [config]);

  const activeTutorial = tutorials[activeSection] || tutorials[Object.keys(tutorials)[0]];
  const maxSteps = (activeTutorial && activeTutorial.steps) || 1;

  const handleNextStep = () => {
    console.log("[TutorialSystem] Next step for:", activeSection);
    if (progress < maxSteps - 1) {
      setProgress((prev) => prev + 1);
    } else {
      if (onClose) onClose();
    }
  };

  const handleSectionChange = (section) => {
    console.log("[TutorialSystem] Section changed to:", section);
    setActiveSection(section);
    setProgress(0);
  };

  if (!isOpen) return null;

  return (
    <div className="tutorial-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000 }}>
      <div className="tutorial-modal" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', background: 'white', borderRadius: 12, padding: 24, width: '90%', maxWidth: 600 }}>
        <div className="tutorial-header">
          <h2>Tutorial: {tutorials[activeSection]?.title}</h2>
          <button onClick={onClose} className="close-btn">×</button>
        </div>
        <div className="tutorial-tabs" style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {Object.entries(tutorials).map(([key, tutorial]) => (
            <button
              key={key}
              onClick={() => handleSectionChange(key)}
              className={`tutorial-tab ${activeSection === key ? 'active' : ''}`}
              style={{ padding: '8px 12px', borderRadius: 6, background: activeSection === key ? '#667eea' : '#f1f5f9', color: activeSection === key ? 'white' : '#64748b' }}
            >
              {tutorial.icon} {tutorial.title}
            </button>
          ))}
        </div>
        <div className="tutorial-content" style={{ minHeight: 200, marginBottom: 16 }}>
          <div className="tutorial-step">
            <h3>Step {progress + 1} of {tutorials[activeSection]?.steps}</h3>
            <p>Learn how to use {tutorials[activeSection]?.title.toLowerCase()} features effectively.</p>
            <div className="tutorial-progress" style={{ background: '#e2e8f0', borderRadius: 8, height: 8, marginTop: 16 }}>
              <div className="progress-bar" style={{ background: '#667eea', height: '100%', borderRadius: 8, width: `${((progress + 1) / tutorials[activeSection]?.steps) * 100}%` }}></div>
            </div>
          </div>
        </div>
        <div className="tutorial-actions" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={onClose} className="tutorial-skip">Skip Tutorial</button>
          <div className="tutorial-nav">
            <button onClick={handleNextStep} disabled={progress >= (tutorials[activeSection]?.steps - 1)} className="tutorial-next">
              {progress >= (tutorials[activeSection]?.steps - 1) ? "Complete" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatInput({
  input,
  onInputChange,
  onSend,
  onChooseFile,
  onFileChange,
  streaming,
  fileInputRef,
  selectedFile,
  onRemoveFile,
}) {
  return (
    <div className="chat-input">
      <input
        type="file"
        ref={fileInputRef}
        onChange={onFileChange}
        style={{ display: "none" }}
      />
      <div className="input-row">
        <button
          className="action-btn upload-btn"
          onClick={onChooseFile}
          disabled={streaming}
        >
          {selectedFile ? "File Ready" : "Upload"}
        </button>
        <div className="input-container">
          {selectedFile && (
            <div className="attachment-chip" role="status" aria-label={`Attachment ${selectedFile.name}`}>
              <span className="name">{selectedFile.name}</span>
              <button type="button" className="remove" onClick={onRemoveFile} aria-label="Remove attachment">×</button>
            </div>
          )}
          <textarea
            className="chat-input-box"
            value={input}
            onChange={onInputChange}
            placeholder={
              selectedFile
                ? `Attached: ${selectedFile.name}. Add a message or process now.`
                : "Type your message here..."
            }
            disabled={streaming}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
          />
          <button
            className="action-btn send-btn"
            onClick={onSend}
            disabled={streaming || (!input.trim() && !selectedFile)}
          >
            {streaming ? "Sending..." : selectedFile ? "Process" : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** ---------- Main App ---------- */
export default function App() {
  // --- State and Refs ---
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [conv, setConv] = useState(() => startConversation());
  const [streaming, setStreaming] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [config, setConfig] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [credits, setCredits] = useState(0);
  const [showTutorial, setShowTutorial] = useState(false);
  
  const cancelRef = useRef(null);
  const fileInputRef = useRef(null);
  const chatWindowRef = useRef(null);

  // --- Memos ---
  const mode = useMemo(() => "ai-assistant", []);
  const currentTutorial = useMemo(() => "video", []);
  const conversations = useMemo(() => [
    {
      id: conv.conversationId, 
      title: "Current Chat", 
      lastMessage: new Date().toLocaleDateString() 
    }
  ], [conv.conversationId]);

  // --- Effects ---
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const cfg = await configLoader.initialize();
        setConfig(cfg);
        if (cfg) {
          const defaultOpen = cfg?.ui?.layout?.sidebar?.defaultOpen;
          setSidebarOpen(typeof defaultOpen === "boolean" ? defaultOpen : true);
          const defaultCredits = cfg?.features?.billing?.defaultCredits;
          setCredits(typeof defaultCredits === "number" ? defaultCredits : 0);
        } else {
          setSidebarOpen(true);
          setCredits(0);
        }
      } catch (error) {
        console.error("Failed to load configuration:", error);
      }
    };
    loadConfig();
  }, []);

  useEffect(() => {
    if (chatWindowRef.current) {
      chatWindowRef.current.scrollTo({ top: chatWindowRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, streaming]);

  // --- Loading Guard ---
  if (!config) {
    return <div>Loading...</div>; // or a spinner
  }

  // --- Handlers ---
  const handleAddCredits = async () => {
    console.log("[App] Add credits requested");
    try {
      setCredits(prev => prev + 10);
    } catch (err) {
      console.error("[App] Add credits failed:", err);
    }
  };

  const handleUpgradeCredits = async () => {
    console.log("[App] Upgrade credits requested");
    try {
      setCredits(prev => prev + 50);
    } catch (error) {
      console.error("[App] Credit upgrade failed:", error);
    }
  };

  const handleCloseTutorial = () => {
    console.log("[App] Closing tutorial");
    setShowTutorial(false);
  };

  const handleToggleSidebar = () => {
    console.log("[App] Toggling sidebar:", !sidebarOpen);
    setSidebarOpen(!sidebarOpen);
  };

  const handleNewConversation = () => {
    console.log('[App] New conversation via sidebar');
    setConv(startConversation());
    setMessages([]);
  };

  const handleSelectConversation = (convId) => {
    console.log("[App] Selecting conversation:", convId);
    (async () => {
      try {
        const resp = await processNaturalLanguage("", { conversationId: convId });
        if (!resp.error && resp.data && Array.isArray(resp.data.messages)) {
          setMessages(resp.data.messages);
        } else {
          console.warn("[App] No messages found for conversation", convId, resp);
          setMessages([
            {
              id: "sys-hello",
              role: "assistant",
              type: "text",
              content: "No history found for this conversation.",
            },
          ]);
        }
      } catch (e) {
        console.error("[App] Failed to load conversation history:", e);
      }
    })();
  };

  const onDrop = (e) => {
    e.preventDefault();
    if (streaming) return;
    const f = e.dataTransfer.files?.[0];
    if (f) setSelectedFile(f);
  };
  const onDragOver = (e) => e.preventDefault();

  const handleChooseFile = () => fileInputRef.current?.click();

  const handleFileChange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setSelectedFile(f);
  };

  const handleUpload = async () => {
    if (!selectedFile || streaming) return;

    setMessages((m) => [
      ...m,
      {
        id: crypto.randomUUID(),
        role: "user",
        type: "text",
        content: `File: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)${ 
          input.trim() ? ` - ${input}` : "" 
        }`,
      },
    ]);

    setStreaming(true);
    try {
      const res = await apiUploadFile(selectedFile, input);
      if (res.error || res.data?.error) {
        setMessages((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            type: "text",
            content: res.data?.error || res.data?.message || "File upload failed.",
          },
        ]);
      } else if (res.data?.generation_id && res.data?.image_url) {
        setMessages((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            type: "image",
            content: { generation_id: res.data.generation_id, image_url: res.data.image_url },
          },
        ]);
      } else if (typeof res.data === "string") {
        setMessages((m) => [
          ...m,
          { id: crypto.randomUUID(), role: "assistant", type: "text", content: res.data },
        ]);
      } else {
        setMessages((m) => [
          ...m,
          { id: crypto.randomUUID(), role: "assistant", type: "json", content: res.data },
        ]);
      }
    } catch (e) {
      console.error("Upload failed:", e);
    } finally {
      setStreaming(false);
      setSelectedFile(null);
      setInput("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSend = async () => {
    if (streaming) return;

    if (selectedFile) {
      await handleUpload();
      return;
    }
    const text = input.trim();
    if (!text) return;

    const userMsgId = crypto.randomUUID();
    const asstMsgId = crypto.randomUUID();

    setMessages((m) => [
      ...m,
      { id: userMsgId, role: "user", type: "text", content: text },
      { id: asstMsgId, role: "assistant", type: "text", content: "" },
    ]);
    setInput("");
    setStreaming(true);

    try {
      const context = {
        mode,
        hints:
          mode === "media-server"
            ? { target: "media" }
            : mode === "file-processor"
            ? { target: "files" }
            : mode === "image-generator"
            ? { target: "images" }
            : { target: "chat" },
      };

      const result = await (async () => {
        let acc = "";
  // Add a slight delay before showing first tokens to feel more "thoughtful"
  await new Promise((r) => setTimeout(r, 280));
        const ctlPromise = sendMessage({
          text,
          conversationId: conv.conversationId,
          context,
          stream: true,
          onToken: (t) => {
            acc += t;
            setMessages((m) =>
              m.map((mm) => (mm.id === asstMsgId ? { ...mm, content: acc } : mm))
            );
          },
          onEvent: (ev) => {
            if (ev.type === "tool") {
              setMessages((m) =>
                m.map((mm) =>
                  mm.id === asstMsgId
                    ? { ...mm, content: acc + "\n\n[tool call detected…]" } 
                    : mm
                )
              );
            }
          },
        });

        cancelRef.current = ctlPromise.cancel;
        const { response } = await ctlPromise;
        cancelRef.current = null;
        return response;
      })();

      if (result?.toolCalls?.length) {
        setMessages((m) =>
          m.map((mm) =>
            mm.id === asstMsgId
              ? {
                  ...mm,
                  type: "json",
                  content: { tools: result.toolCalls, text: result.text || "" },
                }
              : mm
          )
        );
      }
    } catch (e) {
      console.error("[chat] stream error", e);
      setMessages((m) =>
        m.map((mm) =>
          mm.id === asstMsgId
            ? { ...mm, content: mm.content || "Something went wrong." }
            : mm
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  // --- Render Logic ---
  if (messages.length === 0) {
    return (
      <div className="App-container welcome-mode" onDrop={onDrop} onDragOver={onDragOver}>
        <div className="welcome-content-container">
          <h1 className="welcome-title">AI Creative Design Studio</h1>
          <p className="welcome-subtitle">Start a conversation or upload a file to begin.</p>
        </div>
        <ChatInput
          input={input}
          onInputChange={(e) => setInput(e.target.value)}
          onSend={handleSend}
          onChooseFile={handleChooseFile}
          onFileChange={handleFileChange}
          streaming={streaming}
          fileInputRef={fileInputRef}
          selectedFile={selectedFile}
        />
      </div>
    );
  }

  return (
    <div className="App-container" onDrop={onDrop} onDragOver={onDragOver}>
      {showTutorial && (
        <TutorialSystem
          isOpen={showTutorial}
          onClose={handleCloseTutorial}
          currentTutorial={currentTutorial}
          config={config}
        />
      )}
      <Sidebar
        isOpen={sidebarOpen}
        onToggle={handleToggleSidebar}
        conversations={conversations}
        onSelectConversation={handleSelectConversation}
        currentConvId={conv.conversationId}
        onNewConversation={handleNewConversation}
        onAddCredits={handleAddCredits}
        onUpgradePlan={handleUpgradeCredits}
        credits={credits}
      />
      {sidebarOpen && <div className="sidebar-overlay" onClick={handleToggleSidebar} aria-hidden="true"></div>}
      <div className={`main-content ${sidebarOpen ? 'with-sidebar' : ''}`}>
        <div className="chat-column">
          <header className="App-header">
            <button className="hamburger-btn" onClick={handleToggleSidebar} aria-label="Open menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </button>
            <div className="header-title" style={{ textAlign: 'center', width: '100%' }}>
              <h1 style={{ margin: 0, fontSize: '1.25rem' }}>AI Creative Design Studio</h1>
            </div>
          </header>
          <MediaBilling
            apiKey={config?.authentication?.default_api_key}
            baseUrl={config?.services?.api_gateway?.base_url}
          />
          <div className="chat-window" ref={chatWindowRef}>
            {messages.map((m) => (
              <div key={m.id} className={`message-row ${m.role}`}>
                <div className={`avatar ${m.role}`} aria-hidden="true">{m.role === 'assistant' ? '🤖' : '🧑'}</div>
                <div className={`message ${m.role}`}>
                  {m.type === "image" ? (
                    <ImageMessage
                      generation_id={m.content?.generation_id}
                      image_url={m.content?.image_url}
                    />
                  ) : m.type === "json" ? (
                    <JsonViewer data={m.content} />
                  ) : (
                    <p className="text">{m.content}</p>
                  )}
                </div>
              </div>
            ))}
            {streaming && (
              <div className="message-row assistant">
                <div className="avatar assistant" aria-hidden="true">🤖</div>
                <div className="message assistant">
                  <TypingIndicator />
                </div>
              </div>
            )}
          </div>
          <ChatInput
            input={input}
            onInputChange={(e) => setInput(e.target.value)}
            onSend={handleSend}
            onChooseFile={handleChooseFile}
            onFileChange={handleFileChange}
            streaming={streaming}
            fileInputRef={fileInputRef}
            selectedFile={selectedFile}
            onRemoveFile={() => setSelectedFile(null)}
          />
        </div>
      </div>
    </div>
  );
}
