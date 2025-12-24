import React, { useState, useRef, useEffect, type ChangeEvent, type KeyboardEvent } from 'react';
import { Send, Paperclip, X, User, Loader2, Wrench, ShieldAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// --- Types ---
type Role = 'user' | 'assistant';

interface Message {
  id: string;
  role: Role;
  text: string;
  html?: string; // Backend'den gelen HTML içeriği için
  image?: {
    name: string;
    url: string;
  };
  createdAt: number;
}

// --- Utils ---
const generateId = () => Math.random().toString(36).substring(2, 9);

const formatTime = (timestamp: number) => {
  return new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
};

// --- Constants ---
const API_BASE_URL = "http://127.0.0.1:8000";

// --- Components ---

// Button Component
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'ghost' | 'icon' | 'gradient';
  size?: 'default' | 'icon';
}
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = '', variant = 'default', size = 'default', ...props }, ref) => {
    const baseStyles = "inline-flex items-center justify-center rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 active:scale-95";
    
    const variants = {
      default: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-md hover:shadow-primary/20",
      gradient: "bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 shadow-md",
      ghost: "hover:bg-accent hover:text-accent-foreground",
      icon: "hover:bg-accent hover:text-accent-foreground",
    };
    
    const sizes = {
      default: "h-10 px-4 py-2",
      icon: "h-10 w-10",
    };

    const combinedClass = `${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`;
    
    return <button ref={ref} className={combinedClass} {...props} />;
  }
);
Button.displayName = "Button";

// Avatar Component
const Avatar = ({ role }: { role: Role }) => {
  return (
    <div className={`flex h-9 w-9 shrink-0 select-none items-center justify-center rounded-xl border shadow-sm ${role === 'assistant' ? 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white border-blue-400/30' : 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
      {role === 'assistant' ? <Wrench size={18} /> : <User size={18} />}
    </div>
  );
};

// --- Main App Component ---
export default function App() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      text: "Merhaba! Ben Teknik Arıza asistanınız. Sistemlerinizde yaşadığınız sorunları bana anlatabilirsiniz. Sorunu yazabilir veya fotoğraf yükleyebilirsiniz.",
      createdAt: Date.now(),
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [selectedImage, setSelectedImage] = useState<{ file: File; url: string } | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  // Cleanup object URL
  useEffect(() => {
    return () => {
      if (selectedImage) {
        URL.revokeObjectURL(selectedImage.url);
      }
    };
  }, [selectedImage]);

  // Adjust textarea height
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [inputValue]);

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const url = URL.createObjectURL(file);
      setSelectedImage({ file, url });
      e.target.value = '';
    }
  };

  const removeImage = () => {
    if (selectedImage) {
      URL.revokeObjectURL(selectedImage.url);
      setSelectedImage(null);
    }
  };

  const handleSend = async () => {
    // Client-side validation: Ensure at least one field is present
    if ((!inputValue.trim() && !selectedImage) || isTyping) return;

    const currentInput = inputValue.trim();
    const currentImage = selectedImage;

    const newUserMessage: Message = {
      id: generateId(),
      role: 'user',
      text: currentInput,
      image: currentImage ? { name: currentImage.file.name, url: currentImage.url } : undefined,
      createdAt: Date.now(),
    };

    // Update UI immediately (Optimistic UI)
    setMessages((prev) => [...prev, newUserMessage]);
    setInputValue('');
    setSelectedImage(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    // Start Loading
    setIsTyping(true);

    try {
      const formData = new FormData();
      
      // Backend expects 'problem' field (optional if image exists)
      if (currentInput) {
        formData.append("problem", currentInput);
      }
      
      // Backend expects 'image' field (optional if problem exists)
      if (currentImage) {
        formData.append("image", currentImage.file);
      }

      const response = await fetch(`${API_BASE_URL}/api/repair-guide/`, {
        method: 'POST',
        body: formData,
        // Content-Type header is NOT set manually to allow browser to set boundary
      });

      const data = await response.json();

      if (data.ok) {
        // Success: Render text and/or HTML
        const assistantResponse: Message = {
          id: generateId(),
          role: 'assistant',
          text: data.text || "",
          html: data.html, // Store HTML response
          createdAt: Date.now(),
        };
        setMessages((prev) => [...prev, assistantResponse]);
      } else {
        // Backend logic error (ok: false)
        const errorResponse: Message = {
          id: generateId(),
          role: 'assistant',
          text: data.error || "Sunucudan beklenmeyen bir hata döndü.",
          createdAt: Date.now(),
        };
        setMessages((prev) => [...prev, errorResponse]);
      }

    } catch (error) {
      console.error("API Error:", error);
      // Network or Parsing error
      const errorResponse: Message = {
        id: generateId(),
        role: 'assistant',
        text: "Sunucuya bağlanılamadı. Lütfen bağlantınızı kontrol edip tekrar deneyin.",
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, errorResponse]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden font-sans selection:bg-blue-500/30">
      {/* Header */}
      <header className="flex-none h-16 border-b border-border/40 bg-card/30 backdrop-blur-xl px-6 flex items-center justify-between z-20 relative shadow-sm">
        <div className="flex items-center gap-3">
           <div className="relative">
             <div className="bg-gradient-to-tr from-blue-600 to-cyan-500 p-2 rounded-xl shadow-lg shadow-blue-500/20">
               <Wrench size={20} className="text-white" />
             </div>
             <span className="absolute -bottom-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500 border-2 border-background"></span>
             </span>
           </div>
           <div>
             <h1 className="font-bold text-lg tracking-tight bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">
               Teknik Arıza
             </h1>
             <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">7/24 Destek Hattı</p>
           </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-secondary/50 border border-secondary rounded-full">
            <ShieldAlert size={14} className="text-orange-400" />
            <span className="text-xs font-medium text-muted-foreground">Sistem Durumu: <span className="text-green-400">Aktif</span></span>
        </div>
      </header>

      {/* Main Content Wrapper - Centers the chat box */}
      <div className="flex-1 w-full max-w-5xl mx-auto flex flex-col sm:p-4 overflow-hidden">
        
        {/* Chat Box - The "Card" Container */}
        <div className="flex-1 flex flex-col bg-background/50 sm:border sm:border-border/40 sm:rounded-3xl sm:shadow-2xl overflow-hidden relative">
            
            {/* Background Gradient */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/10 via-background to-background pointer-events-none" />
            
            {/* Chat Area */}
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 scroll-smooth custom-scrollbar relative z-10">
              <AnimatePresence initial={false}>
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 15, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                    className={`flex gap-4 ${message.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <Avatar role={message.role} />
                    
                    <div className={`flex flex-col gap-1 max-w-[85%] sm:max-w-[70%]`}>
                      {/* Name & Time */}
                      <div className={`flex items-center gap-2 text-[11px] text-muted-foreground/60 ${message.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                        <span className="font-semibold uppercase tracking-wider text-foreground/80">{message.role === 'user' ? 'Siz' : 'Destek'}</span>
                        <span>{formatTime(message.createdAt)}</span>
                      </div>

                      {/* Message Bubble */}
                      <div
                        className={`relative p-3.5 sm:p-4 text-sm leading-relaxed shadow-md
                          ${message.role === 'user' 
                            ? 'bg-blue-600 text-white rounded-2xl rounded-tr-none shadow-blue-900/20' 
                            : 'bg-secondary/80 border border-border/50 text-foreground rounded-2xl rounded-tl-none'
                          }`}
                      >
                        {message.image && (
                          <div className="mb-3 rounded-lg overflow-hidden border border-black/20 dark:border-white/10 shadow-sm">
                            <img 
                                src={message.image.url} 
                                alt="Attachment" 
                                className="w-full h-auto max-h-72 object-cover bg-black/20" 
                            />
                          </div>
                        )}
                        
                        {/* Render Text */}
                        {message.text && <p className="whitespace-pre-wrap break-words">{message.text}</p>}
                        
                        {/* Render HTML (Backend Response) */}
                        {message.html && (
                          <div 
                            className={`mt-2 prose prose-invert prose-sm max-w-none ${message.text ? 'border-t border-white/10 pt-2' : ''}`}
                            dangerouslySetInnerHTML={{ __html: message.html }} 
                          />
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              {/* Typing Indicator */}
              <AnimatePresence>
                {isTyping && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex gap-4 items-end"
                  >
                    <Avatar role="assistant" />
                    <div className="bg-secondary/80 border border-border/50 px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm flex items-center gap-1.5 h-11">
                        <span className="text-xs text-muted-foreground mr-2 font-medium">Yazıyor</span>
                        <motion.div 
                            className="w-1.5 h-1.5 bg-blue-500 rounded-full"
                            animate={{ y: [0, -4, 0] }}
                            transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
                        />
                        <motion.div 
                            className="w-1.5 h-1.5 bg-blue-500 rounded-full"
                            animate={{ y: [0, -4, 0] }}
                            transition={{ duration: 0.6, repeat: Infinity, delay: 0.15 }}
                        />
                        <motion.div 
                            className="w-1.5 h-1.5 bg-blue-500 rounded-full"
                            animate={{ y: [0, -4, 0] }}
                            transition={{ duration: 0.6, repeat: Infinity, delay: 0.3 }}
                        />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div ref={messagesEndRef} className="h-2" />
            </main>

            {/* Input Area */}
            <footer className="p-4 sm:p-5 border-t border-border/40 bg-card/80 backdrop-blur-xl relative z-20">
                <div className="max-w-5xl mx-auto w-full">
                    {/* Image Preview Area */}
                    <AnimatePresence>
                        {selectedImage && (
                            <motion.div 
                                initial={{ opacity: 0, y: 20, height: 0 }}
                                animate={{ opacity: 1, y: 0, height: 'auto' }}
                                exit={{ opacity: 0, y: 20, height: 0 }}
                                className="mb-4 overflow-hidden"
                            >
                                <div className="relative inline-block group">
                                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors rounded-lg z-10" />
                                    <img 
                                        src={selectedImage.url} 
                                        alt="Preview" 
                                        className="h-24 w-auto rounded-lg border border-border shadow-md object-cover" 
                                    />
                                    <button
                                        onClick={removeImage}
                                        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 bg-destructive/90 text-white rounded-full p-1.5 shadow-lg hover:bg-destructive transition-all scale-90 hover:scale-100"
                                        aria-label="Resmi kaldır"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Input Bar */}
                    <div className="relative flex items-end gap-2 bg-secondary/30 p-2 rounded-2xl border border-border/50 focus-within:ring-1 focus-within:ring-primary/50 focus-within:border-primary/50 transition-all shadow-inner">
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            ref={fileInputRef}
                            onChange={handleFileSelect}
                        />
                        
                        <Button 
                            variant="ghost" 
                            size="icon"
                            className="text-muted-foreground hover:text-blue-400 hover:bg-blue-400/10 shrink-0 rounded-xl h-11 w-11"
                            onClick={() => fileInputRef.current?.click()}
                            aria-label="Resim ekle"
                        >
                            <Paperclip size={20} />
                        </Button>

                        <textarea
                            ref={textareaRef}
                            value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Arızayı buraya yazın..."
                            className="flex-1 bg-transparent border-none focus:ring-0 resize-none max-h-48 py-3 px-2 text-sm leading-relaxed custom-scrollbar placeholder:text-muted-foreground/60"
                            rows={1}
                        />

                        <Button 
                            onClick={handleSend}
                            disabled={(!inputValue.trim() && !selectedImage) || isTyping}
                            variant={(!inputValue.trim() && !selectedImage) ? 'ghost' : 'default'}
                            className={`shrink-0 rounded-xl h-11 w-11 transition-all duration-300 ${
                                (inputValue.trim() || selectedImage) 
                                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/25 hover:bg-blue-500' 
                                : 'bg-transparent text-muted-foreground opacity-50'
                            }`}
                            aria-label="Gönder"
                        >
                            {isTyping ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} className={inputValue.trim() ? "translate-x-0.5" : ""} />}
                        </Button>
                    </div>
                    
                    <div className="flex justify-center mt-3 gap-4">
                        <p className="text-[10px] text-muted-foreground/40 font-medium">
                            AI yanıtları hatalı olabilir. Önemli bilgileri kontrol ediniz.
                        </p>
                    </div>
                </div>
            </footer>
        </div>
      </div>
    </div>
  );
}