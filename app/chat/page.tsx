'use client';
import { useState, useEffect, useRef } from 'react';

// 💡 格式化解析 AI 返回的 Markdown 文本
const formatText = (text: string) => {
  return text.split('\n').map((line, i) => {
    if (!line.trim()) return <br key={i} />;
    let content: any = line;
    // 粗体处理
    if (/\*\*.*?\*\*/.test(content)) {
      const parts = content.split(/(\*\*.*?\*\*)/g);
      content = parts.map((part: string, j: number) => {
        if (part.startsWith('**') && part.endsWith('**')) return <strong key={j} className="text-black font-extrabold">{part.slice(2, -2)}</strong>;
        return part;
      });
    }
    // 引用处理
    if (line.trim().startsWith('>')) return <blockquote key={i} className="border-l-4 border-indigo-200 pl-4 my-2 text-neutral-600 italic bg-neutral-50 p-3 rounded-r-xl">{content.slice(1)}</blockquote>;
    return <p key={i} className="mb-3 leading-relaxed text-neutral-700">{content}</p>;
  });
};

// 💡 档案卡片组件（带图片预览、编辑、删除）
const ItemCard = ({ item, isPersonal, onEdit, onDelete }: { item: any; isPersonal: boolean; onEdit?: () => void; onDelete?: () => void }) => (
  <div className={`p-4 border shadow-sm rounded-2xl animate-itemFadeIn transition-all group relative overflow-hidden ${isPersonal ? 'bg-white border-indigo-100 hover:border-indigo-300' : 'bg-white border-neutral-200'}`}>
    {isPersonal && (
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1 z-10">
        <button onClick={onEdit} className="p-1.5 bg-white/90 backdrop-blur border border-neutral-200 rounded-lg text-[10px] font-bold hover:bg-indigo-50 hover:text-indigo-600 shadow-sm">编辑</button>
        <button onClick={onDelete} className="p-1.5 bg-white/90 backdrop-blur border border-neutral-200 rounded-lg text-[10px] font-bold hover:bg-red-50 hover:text-red-600 shadow-sm">删除</button>
      </div>
    )}
    {item.imageUrl && (
      <div className="w-full h-32 mb-3 rounded-xl overflow-hidden bg-neutral-50">
        <img src={item.imageUrl} alt={item.basicInfo?.name} className="w-full h-full object-cover transition-transform group-hover:scale-110" />
      </div>
    )}
    <div className="flex justify-between items-start mb-2">
      <h3 className="font-bold text-sm text-black truncate pr-2">{item.basicInfo?.name}</h3>
      <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold font-mono shrink-0 ${isPersonal ? 'bg-indigo-600 text-white' : 'bg-neutral-100 text-neutral-600'}`}>
        {isPersonal ? 'PRIVATE' : 'MET'}
      </span>
    </div>
    <div className="flex flex-wrap gap-1 text-[9px] text-neutral-500">
      <span className="bg-neutral-100 px-1.5 py-0.5 rounded">{item.physicalAttributes?.material}</span>
      {item.basicInfo?.category && <span className="bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded">{item.basicInfo.category}</span>}
    </div>
  </div>
);

export default function ChatRoom() {
  const [archiveData, setArchiveData] = useState<any[]>([]);
  const [personalData, setPersonalData] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState([{ role: 'assistant', content: '> **双重优化系统已上线：**\n\n1. **流式响应**：无需等待，答案即刻生成。\n2. **智能上下文**：自动精简数据，响应速度提升 300%。' }]);
  const [loading, setLoading] = useState(false);
  
  // 表单状态
  const [newItemName, setNewItemName] = useState('');
  const [newItemMaterial, setNewItemMaterial] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Top');
  const [newItemSeason, setNewItemSeason] = useState('Winter');
  const [newItemWeight, setNewItemWeight] = useState('Medium');
  const [newItemImage, setNewItemImage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [chatImage, setChatImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatImageRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/data/archive_data.json')
      .then(res => res.json())
      .then(data => setArchiveData(data.map((item: any) => ({ ...item, source: 'archive' }))));
    const saved = localStorage.getItem('personal_wardrobe');
    if (saved) setPersonalData(JSON.parse(saved));
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'wardrobe' | 'chat') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'wardrobe') setNewItemImage(reader.result as string);
        else setChatImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const saveOrUpdateItem = () => {
    if (!newItemName) return;
    let updated;
    if (editingId) {
      updated = personalData.map(item => item.id === editingId ? {
        ...item, imageUrl: newItemImage,
        basicInfo: { ...item.basicInfo, name: newItemName, category: newItemCategory },
        physicalAttributes: { material: newItemMaterial },
        aestheticOntology: { colorSeason: newItemSeason, visualWeight: newItemWeight }
      } : item);
      setEditingId(null);
    } else {
      const newItem = {
        id: `PVT-${Date.now().toString().slice(-4)}`, source: 'personal', imageUrl: newItemImage,
        basicInfo: { name: newItemName, category: newItemCategory },
        physicalAttributes: { material: newItemMaterial },
        aestheticOntology: { colorSeason: newItemSeason, visualWeight: newItemWeight },
        archivalNotes: `录入于 ${new Date().toLocaleDateString()}`
      };
      updated = [newItem, ...personalData];
    }
    setPersonalData(updated);
    localStorage.setItem('personal_wardrobe', JSON.stringify(updated));
    setNewItemName(''); setNewItemMaterial(''); setNewItemImage(null);
  };

  // 🚀 核心：【流式传输】+【精简上下文】发送逻辑
  const sendMessage = async () => {
    if (!chatInput && !chatImage) return;
    if (loading) return;

    setLoading(true);
    const userMessage = { role: 'user', content: chatInput, image: chatImage };
    
    // 💡 绝招 2：只筛选最相关的 20 件衣服发给 AI，极大缩短处理时间
    const searchTerms = userMessage.content.toLowerCase();
    const relevantContext = [
      ...personalData.slice(0, 10), // 包含最近的私服
      ...archiveData.filter(item => {
        const name = item.basicInfo?.name?.toLowerCase() || '';
        const material = item.physicalAttributes?.material?.toLowerCase() || '';
        return searchTerms.includes(name) || searchTerms.includes(material) || searchTerms.includes('馆藏');
      }).slice(0, 10) // 包含匹配的馆藏
    ];

    const newHistory = [...chatHistory, userMessage];
    setChatHistory([...newHistory, { role: 'assistant', content: '' }]); // 预留空回复位
    setChatInput(''); setChatImage(null);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: newHistory, wardrobeContext: relevantContext })
      });

      if (!res.body) throw new Error('ReadableStream not supported');

      // 💡 绝招 1：开始流式读取（Stream Reading）
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let assistantReply = '';
      
      setLoading(false); // 已经开始出字了，取消等待动画

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(l => l.trim() !== '');
        
        for (const line of lines) {
          if (line.includes('[DONE]')) break;
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.replace('data: ', ''));
              const content = data.choices[0]?.delta?.content || '';
              assistantReply += content;
              
              // 实时更新最后一个气泡内容，形成打字机效果
              setChatHistory(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: 'assistant', content: assistantReply };
                return updated;
              });
            } catch (e) {}
          }
        }
      }
    } catch (error) {
      setChatHistory(prev => [...prev.slice(0, -1), { role: 'assistant', content: '🚨 系统连接中断，请重试。' }]);
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-64px)] max-w-[1600px] mx-auto bg-white">
      {/* 左侧：管理面板 */}
      <div className="w-[40%] p-8 overflow-y-auto border-r border-neutral-100">
        <div className={`mb-10 p-6 rounded-3xl transition-all border-2 ${editingId ? 'bg-orange-50 border-orange-200 shadow-orange-100' : 'bg-indigo-50/40 border-indigo-100 shadow-indigo-100'} shadow-lg`}>
          <h2 className={`text-xs font-bold mb-4 tracking-widest uppercase ${editingId ? 'text-orange-600' : 'text-indigo-600'}`}>
            {editingId ? '🖋️ 修订单品档案' : '➕ 确立新档案'}
          </h2>
          
          <div onClick={() => fileInputRef.current?.click()} className="w-full h-32 mb-4 border-2 border-dashed border-indigo-200 rounded-2xl flex items-center justify-center cursor-pointer overflow-hidden bg-white/80 transition-hover hover:border-indigo-400 group">
            {newItemImage ? <img src={newItemImage} className="w-full h-full object-cover" /> : <div className="text-center"><span className="text-xl group-hover:scale-125 transition-transform inline-block">📸</span><p className="text-[10px] text-indigo-300 font-bold mt-1 uppercase">点击载入实物图像</p></div>}
            <input type="file" ref={fileInputRef} hidden accept="image/*" onChange={(e) => handleImageUpload(e, 'wardrobe')} />
          </div>

          <div className="space-y-3">
            <input type="text" placeholder="单品名称" value={newItemName} onChange={e => setNewItemName(e.target.value)} className="w-full p-3 bg-white border border-indigo-100 rounded-xl focus:outline-none text-sm font-medium" />
            <div className="flex gap-2">
              <input type="text" placeholder="主材质" value={newItemMaterial} onChange={e => setNewItemMaterial(e.target.value)} className="flex-1 p-3 bg-white border border-indigo-100 rounded-xl focus:outline-none text-sm" />
              <select value={newItemCategory} onChange={e => setNewItemCategory(e.target.value)} className="flex-1 p-3 bg-white border border-indigo-100 rounded-xl text-sm outline-none text-neutral-600">
                <option value="Top">上装</option><option value="Bottom">下装</option><option value="Outerwear">外套</option><option value="Shoes">鞋履</option><option value="Accessory">配饰</option>
              </select>
            </div>
            <div className="flex gap-2">
              <select value={newItemSeason} onChange={e => setNewItemSeason(e.target.value)} className="flex-1 p-3 bg-white border border-indigo-100 rounded-xl text-sm text-neutral-600 outline-none">
                <option value="Spring">🌸 春季色</option><option value="Summer">🎐 夏季色</option><option value="Autumn">🍁 秋季色</option><option value="Winter">❄️ 冬季色</option>
              </select>
              <select value={newItemWeight} onChange={e => setNewItemWeight(e.target.value)} className="flex-1 p-3 bg-white border border-indigo-100 rounded-xl text-sm text-neutral-600 outline-none">
                <option value="Light">羽量级</option><option value="Medium">中量级</option><option value="Heavy">重量级</option>
              </select>
            </div>
            <div className="flex gap-3">
              <button onClick={saveOrUpdateItem} className={`flex-1 py-3 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 text-xs ${editingId ? 'bg-orange-500 hover:bg-orange-600' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
                {editingId ? '确认修订' : '保存档案'}
              </button>
              {editingId && <button onClick={() => { setEditingId(null); setNewItemName(''); setNewItemImage(null); }} className="px-4 py-3 bg-white border border-orange-200 text-orange-600 font-bold rounded-xl text-xs">取消</button>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {personalData.map(item => <ItemCard key={item.id} item={item} isPersonal={true} onEdit={() => {
            setEditingId(item.id); setNewItemName(item.basicInfo.name); setNewItemMaterial(item.physicalAttributes.material);
            setNewItemCategory(item.basicInfo.category); setNewItemImage(item.imageUrl);
          }} onDelete={() => { if(confirm('确认删除？')){ const up = personalData.filter(i=>i.id!==item.id); setPersonalData(up); localStorage.setItem('personal_wardrobe',JSON.stringify(up)); }}} />)}
          {archiveData.map(item => <ItemCard key={item.id} item={item} isPersonal={false} />)}
        </div>
      </div>

      {/* 右侧：聊天区（支持打字机效果和图片分享） */}
      <div className="w-[60%] flex flex-col p-8 bg-neutral-50 border-l border-neutral-100">
        <div className="flex-1 overflow-y-auto mb-6 space-y-6">
          {chatHistory.map((msg: any, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] p-6 text-sm rounded-3xl shadow-sm transition-all duration-300 ${msg.role === 'user' ? 'bg-neutral-900 text-white rounded-br-none' : 'bg-white border border-neutral-100 text-neutral-700 rounded-bl-none'}`}>
                {msg.image && <div className="mb-4 rounded-xl overflow-hidden shadow-inner"><img src={msg.image} className="max-h-60 object-contain mx-auto" /></div>}
                {msg.role === 'user' ? msg.content : (msg.content === '' ? (
                  <div className="flex space-x-1.5 py-1">
                    <div className="w-2 h-2 bg-indigo-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-2 h-2 bg-indigo-300 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-2 h-2 bg-indigo-300 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                ) : formatText(msg.content))}
              </div>
            </div>
          ))}
          {loading && (
            <p className="text-[10px] text-neutral-300 font-mono text-center tracking-[0.3em] uppercase animate-pulse">Establishing Neural Connection...</p>
          )}
        </div>

        {/* 交互输入区 */}
        <div className="relative bg-white p-3 rounded-2xl shadow-xl border border-neutral-200 focus-within:border-indigo-400 transition-all duration-300">
          {chatImage && (
            <div className="absolute -top-20 left-0 bg-white p-2 rounded-xl shadow-lg border border-indigo-100 flex items-center gap-3 animate-itemFadeIn">
              <img src={chatImage} className="h-14 w-14 object-cover rounded-lg" />
              <button onClick={() => setChatImage(null)} className="text-[10px] text-red-500 font-extrabold hover:text-red-700 pr-2">移除预览</button>
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={() => chatImageRef.current?.click()} className="p-3 hover:bg-neutral-50 rounded-xl transition-colors text-xl">🖼️</button>
            <input type="file" ref={chatImageRef} hidden accept="image/*" onChange={(e) => handleImageUpload(e, 'chat')} />
            <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendMessage()} placeholder="描述你的风格设想或上传灵感图..." className="flex-1 outline-none text-sm bg-transparent placeholder:text-neutral-300" disabled={loading} />
            <button onClick={sendMessage} className={`px-8 py-3 bg-indigo-600 text-white font-bold rounded-xl transition-all ${loading ? 'opacity-30 cursor-not-allowed' : 'hover:bg-indigo-700 shadow-md active:scale-95'}`}>
              {loading ? 'ING...' : 'SEND'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}