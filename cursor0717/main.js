// DOM 元素
const userInput = document.getElementById('user-input');
const teacherResponse = document.getElementById('teacher-response');
const responseStatus = document.getElementById('response-status');
const videoPlayer = document.getElementById('video-player');

// API 配置
const API_URL = 'https://api.coze.cn/v1/workflows/chat';
const API_KEY = (localStorage.getItem('coze_api_key') || 'sat_nuvHSPQpEwcRWwpbmJlH1IRwJueUpZP9LiyCH0mZAjoiVg4IYtY4beWkFRz6kPom').trim();
const WORKFLOW_ID = (localStorage.getItem('coze_chat_workflow_id') || '7534260727356882986').trim();

// 专门用于“图片讲稿”的工作流（与你在 test-workflow.html 里用的是同一个）
const IMAGE_LESSON_API_URL = 'https://api.coze.cn/v1/workflows/chat';
const IMAGE_LESSON_WORKFLOW_ID = '7593736914549702708';

// 对话历史存储
let chatHistory = [];

// 公式修复功能
function fixFormulasInText(text) {
  if (window.formulaFixer && window.formulaFixer.hasFormulaIssues(text)) {
    return window.formulaFixer.fixFormulas(text);
  }
  return text;
}

// 渲染包含公式的内容
async function renderMathContent(element, content) {
  const fixedContent = fixFormulasInText(content);
  element.innerHTML = fixedContent;
  
  if (window.MathJax && (fixedContent.includes('$') || fixedContent.includes('\\('))) {
    await MathJax.typesetPromise([element]);
  }
}

// 从 localStorage 加载对话历史（后台保存，不显示）
function loadChatHistory() {
  const saved = localStorage.getItem('coze_chat_history');
  if (saved) {
    try {
      chatHistory = JSON.parse(saved);
    } catch (e) {
      console.error('加载对话历史失败:', e);
      chatHistory = [];
    }
  }
}

// 保存对话历史到 localStorage
function saveChatHistory() {
  try {
    localStorage.setItem('coze_chat_history', JSON.stringify(chatHistory));
  } catch (e) {
    console.error('保存对话历史失败:', e);
  }
}



// 添加消息到历史记录（后台保存，不显示在界面上）
function appendMessage(text, sender) {
  // 保存到对话历史
  chatHistory.push({
    text: text,
    sender: sender,
    timestamp: new Date().toISOString()
  });
  saveChatHistory();
}

// 清空老师回复区域
function clearTeacherResponse() {
  teacherResponse.innerHTML = `
    <div class="response-placeholder">
      <p>AI老师的专业解答将在这里显示</p>
    </div>
  `;
  responseStatus.textContent = '等待提问...';
}

// 显示老师回复
function showTeacherResponse(text) {
  // 检查是否正在进行流式处理
  const streamEl = document.getElementById('response-stream');
  if (streamEl) {
    console.log('✗ 流式处理期间跳过 showTeacherResponse');
    return;
  }
  
  // 过滤系统消息
  if (text && (text.includes('msg_type') || 
               text.includes('generate_answer_finish') || 
               text.includes('FinData'))) {
    console.log('✗ showTeacherResponse 过滤系统消息');
    return;
  }
  
  // 过滤掉 * 和 # 符号
  let filteredText = text.replace(/[*#]/g, '');
  
  // 自动修复公式乱码
  if (window.formulaFixer && window.formulaFixer.hasFormulaIssues(filteredText)) {
    filteredText = window.formulaFixer.fixFormulas(filteredText);
    console.log('自动修复了老师回复中的公式乱码');
  }

  teacherResponse.innerHTML = `
    <div class="response-content">
      ${filteredText.replace(/\n/g, '<br>')}
      <div class="audio-controls">
        <button class="play-audio-btn" onclick="toggleAudioPlayback('${filteredText.replace(/'/g, "\\'")}')">
          <span class="btn-icon">🔊</span>
          <span class="btn-text">播放语音</span>
        </button>
      </div>
    </div>
  `;
  responseStatus.textContent = '回复完成';
  
  // 如果包含数学公式，重新渲染 MathJax
  if (filteredText.includes('$') || filteredText.includes('\\(') || filteredText.includes('\\[')) {
    console.log('检测到数学公式，开始渲染...');
    if (window.MathJax && window.MathJax.typesetPromise) {
      MathJax.typesetPromise([teacherResponse]).then(() => {
        console.log('数学公式渲染完成');
      }).catch(err => {
        console.error('MathJax 渲染失败:', err);
      });
    }
  }

  // 注意：语音播放现在在流式处理中处理，这里不再自动播放
}

// 显示加载状态
function showLoading() {
  responseStatus.innerHTML = '<span class="loading"></span> 正在思考中...';
  teacherResponse.innerHTML = `
    <div class="response-placeholder">
      <div class="loading"></div>
      <p>AI老师正在为您准备专业解答...</p>
    </div>
  `;
}

// === 流式渲染：开始/追加/结束 ===
function beginStreamResponse() {
  responseStatus.textContent = '正在回复...';
  teacherResponse.innerHTML = `
    <div class="response-content">
      <div id="response-stream"></div>
    </div>
  `;
}

function appendStreamText(chunk) {
  const el = document.getElementById('response-stream');
  if (!el || !chunk || !chunk.trim()) return;
  
  // 强化过滤系统消息
  const chunkStr = String(chunk);
  if (chunkStr.includes('msg_type') || 
      chunkStr.includes('generate_answer_finish') || 
      chunkStr.includes('FinData') ||
      chunkStr.includes('"finish_reason"') ||
      chunkStr.includes('from_module') ||
      chunkStr.includes('from_unit') ||
      chunkStr.startsWith('{') && chunkStr.includes('}')) {
    console.log('✗ appendStreamText 过滤系统消息:', chunkStr.substring(0, 50) + '...');
    return;
  }
  
  // 检查是否已经包含这个内容（防止重复）
  const currentContent = el.innerHTML || '';
  let filtered = chunkStr.replace(/[*#]/g, '');
  
  // 自动修复公式乱码
  if (window.formulaFixer && window.formulaFixer.hasFormulaIssues(filtered)) {
    filtered = window.formulaFixer.fixFormulas(filtered);
    console.log('流式处理中修复了公式乱码');
  }
  
  if (currentContent.includes(filtered)) {
    console.log('✗ appendStreamText 跳过重复内容:', filtered.substring(0, 30) + '...');
    return;
  }
  
  el.innerHTML += filtered.replace(/\n/g, '<br>');
  el.scrollTop = el.scrollHeight;
}

function endStreamResponse(finalText) {
  // 流式处理完成，只需要更新状态和添加音频控制按钮
  responseStatus.textContent = '回复完成';

  // 在流式内容后添加音频控制按钮（不显示任何文本内容）
  const streamEl = document.getElementById('response-stream');
  if (streamEl) {
    // 获取已经显示的内容作为音频播放的文本
    const displayedContent = streamEl.textContent || streamEl.innerText || '';
    if (displayedContent.trim()) {
      streamEl.innerHTML += `
        <div class="audio-controls">
          <button class="play-audio-btn" onclick="toggleAudioPlayback('${displayedContent.replace(/'/g, "\\'")}')">
            <span class="btn-icon">🔊</span>
            <span class="btn-text">播放语音</span>
          </button>
        </div>
      `;
      
      // 如果包含数学公式，重新渲染 MathJax
      const content = streamEl.innerHTML;
      if (content.includes('$') || content.includes('\\(') || content.includes('\\[')) {
        console.log('流式处理完成，检测到数学公式，开始渲染...');
        if (window.MathJax && window.MathJax.typesetPromise) {
          MathJax.typesetPromise([streamEl]).then(() => {
            console.log('流式处理的数学公式渲染完成');
          }).catch(err => {
            console.error('流式处理的MathJax渲染失败:', err);
          });
        }
      }
    }
  }
}

// 发送消息主函数
async function sendMessage() {
  const input = userInput.value.trim();
  if (!input) {
    alert('请输入您的问题');
    return;
  }

  // 清空语音队列，停止当前播放
  voiceQueue = [];
  isPlayingVoice = false;
  if (window.currentPlayingAudio) {
    window.currentPlayingAudio.pause();
    window.currentPlayingAudio = null;
  }
  if (speechSynthesis) {
    speechSynthesis.cancel();
  }

  // 后台保存学生问题
  appendMessage(input, 'user');

  // 显示加载状态
  showLoading();

  try {
    console.log('发送请求到:', API_URL);
    console.log('使用 Token:', API_KEY.substring(0, 10) + '...');

    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify({
        parameters: {
          input: input
        },
        additional_messages: [
          {
            content_type: 'text',
            role: 'user',
            type: 'question',
            content: input
          }
        ],
        workflow_id: WORKFLOW_ID
      })
    });

    console.log('响应状态:', res.status);

    if (!res.ok) {
      const errorText = await res.text();
      console.error('API 错误:', res.status, errorText);
      if (res.status === 401) {
        const hint = '未配置或无效的 Coze API Key。请在控制台执行: localStorage.setItem(\'coze_api_key\', \'sat_xxx\') 并可选设置 localStorage.setItem(\'coze_chat_workflow_id\', \'xxxx\') 然后刷新页面。';
        const errorMsg401 = `[API 错误: 401] ${hint}`;
        appendMessage(errorMsg401, 'bot');
        showTeacherResponse(errorMsg401);
        return;
      }
      const errorMsg = `[API 错误: ${res.status}]`;
      appendMessage(errorMsg, 'bot');
      showTeacherResponse(errorMsg);
      return;
    }

    // === 只保留流式响应处理 ===
    beginStreamResponse();

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let reply = '';
    let currentSegment = '';
    let processedHashes = new Set();

    const processLine = (line) => {
      const raw0 = line.replace(/\r$/, '');
      const raw = raw0.trimStart();
      if (!raw.startsWith('data:')) return;
      let payload = raw.replace(/^data:\s*/, '');
      if (payload.startsWith('data:')) payload = payload.slice(5).trimStart();
      
      try {
        const data = JSON.parse(payload);
        
        // 处理错误响应
        if (data && data.code && data.code !== 0) {
          console.error('API返回错误:', data);
          const errorMsg = `API错误: ${data.code} - ${data.msg}`;
          appendMessage(errorMsg, 'bot');
          showTeacherResponse(errorMsg);
          return;
        }
        
        if (data && data.content) {
          let textPart = '';
          try {
            const maybeObj = JSON.parse(data.content);
            if (maybeObj && typeof maybeObj === 'object' && 'output' in maybeObj) {
              textPart = String(maybeObj.output || '');
            } else {
              textPart = String(data.content);
            }
          } catch (_) {
            textPart = String(data.content);
          }

          // 过滤掉系统消息和无关的 JSON 数据
          if (textPart && (
            textPart.includes('msg_type') || 
            textPart.includes('generate_answer_finish') || 
            textPart.includes('FinData') ||
            textPart.includes('"finish_reason"') ||
            textPart.includes('from_module') ||
            textPart.includes('from_unit') ||
            textPart.startsWith('{"msg_type"')
          )) {
            console.log('✗ 过滤系统消息:', textPart.substring(0, 50) + '...');
            return;
          }
          
          // 额外检查：如果内容看起来像 JSON 系统消息，也过滤掉
          if (textPart && textPart.trim().startsWith('{') && textPart.trim().endsWith('}')) {
            try {
              const jsonCheck = JSON.parse(textPart.trim());
              if (jsonCheck.msg_type || jsonCheck.finish_reason !== undefined) {
                console.log('✗ 过滤 JSON 系统消息:', textPart.substring(0, 50) + '...');
                return;
              }
            } catch (e) {
              // 不是有效的 JSON，继续处理
            }
          }

          if (textPart && textPart.trim()) {
            // 更严格的去重：基于内容和位置的组合哈希
            const contentHash = `${reply.length}_${textPart.trim()}`;
            
            // 三重检查确保不重复
            if (!processedHashes.has(contentHash) && 
                !processedHashes.has(textPart.trim()) && 
                !reply.includes(textPart.trim())) {
              
              processedHashes.add(contentHash);
              processedHashes.add(textPart.trim());
              
              reply += textPart;
              currentSegment += textPart;
              appendStreamText(textPart);
              console.log('✓ 添加新文本:', textPart.substring(0, 30) + '...');
            } else {
              console.log('✗ 跳过重复内容:', textPart.substring(0, 30) + '...');
            }

            // 遇到句号则触发语音播放（完整句）
            if (currentSegment.includes('。')) {
              const sentences = currentSegment.split('。');
              for (let i = 0; i < sentences.length - 1; i++) {
                const sentence = sentences[i].trim();
                if (sentence && autoVoiceEnabled) {
                  const filtered = sentence.replace(/[*#]/g, '');
                  if (filtered.trim()) {
                    const sentenceKey = filtered + '。';
                    if (!processedHashes.has(sentenceKey)) {
                      processedHashes.add(sentenceKey);
                      console.log('播放句子:', sentenceKey);
                      playTeacherVoice(sentenceKey);
                    }
                  }
                }
              }
              currentSegment = sentences[sentences.length - 1];
            }
          }
        }
      } catch (e) {
        console.log('解析 SSE 数据失败:', raw, e);
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // 按行处理，保留最后半行
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) processLine(line);
    }
    // 处理残余行
    if (buffer) {
      const rest = buffer.split('\n');
      for (const line of rest) processLine(line);
    }

    // 播放最后一段
    if (currentSegment.trim() && autoVoiceEnabled) {
      const filteredSegment = currentSegment.replace(/[*#]/g, '');
      if (filteredSegment.trim()) {
        const finalSentence = filteredSegment.endsWith('。') ? filteredSegment : filteredSegment + '。';
        if (!processedHashes.has(finalSentence)) {
          processedHashes.add(finalSentence);
          console.log('播放最后一句:', finalSentence);
          playTeacherVoice(finalSentence);
        }
      }
    }

    // 结束渲染与入库
    if (reply) {
      appendMessage(reply, 'bot');
      // 只更新状态，不传递完整内容避免重复显示
      endStreamResponse('');
    } else {
      const noReplyMsg = '[未获取到回复]';
      appendMessage(noReplyMsg, 'bot');
      endStreamResponse(noReplyMsg);
    }

  } catch (err) {
    console.error('请求异常:', err);
    const errorMsg = `[请求失败: ${err.message}]`;
    appendMessage(errorMsg, 'bot');
    showTeacherResponse(errorMsg);
  } finally {
    // 恢复举手按钮状态
    updateRaiseHandButton(false);
  }
}

// 文档（PPT/PPTX/PDF）上传与预览
function selectDocument() {
  const input = document.getElementById('doc-file-input');
  if (input) input.click();
}

async function handleDocumentUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const fileName = file.name.toLowerCase();
  const isPDF = fileName.endsWith('.pdf');
  const isPPT = fileName.endsWith('.ppt') || fileName.endsWith('.pptx');

  const videoContainer = document.getElementById('video-player-container');
  const docContainer = document.getElementById('doc-viewer-container');
  const pdfViewer = document.getElementById('pdf-viewer');

  if (isPDF) {
    const url = URL.createObjectURL(file);
    if (pdfViewer) pdfViewer.src = url;
    if (docContainer) docContainer.style.display = 'block';
    if (videoContainer) videoContainer.style.display = 'none';
    console.log('PDF 文档已加载:', file.name);
    return;
  }

  if (isPPT) {
    alert('当前浏览器无法直接预览 PPT，请将 PPT 另存为 PDF 后再上传。\n在 PowerPoint 中：文件 -> 另存为 -> PDF');
    return;
  }

  alert('仅支持上传 PDF、PPT 或 PPTX 文件。');
}







function removeVideo() {
  // 切回视频区域
  const videoEl = document.getElementById('video-player');
  if (videoEl) videoEl.src = '';
  const videoContainer = document.getElementById('video-player-container');
  const docContainer = document.getElementById('doc-viewer-container');
  if (docContainer) docContainer.style.display = 'none';
  if (videoContainer) videoContainer.style.display = 'block';
  const docInput = document.getElementById('doc-file-input');
  if (docInput) docInput.value = '';
  console.log('已清空当前文档/视频');
}

// 导出对话记录
function exportChat() {
  if (chatHistory.length === 0) {
    alert('暂无对话记录可导出');
    return;
  }

  const exportData = {
    exportTime: new Date().toISOString(),
    totalMessages: chatHistory.length,
    messages: chatHistory
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `对话记录_${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 切换主题
function toggleTheme() {
  document.body.classList.toggle('dark-theme');
  const isDark = document.body.classList.contains('dark-theme');
  localStorage.setItem('theme', isDark ? 'dark' : 'light');
}

// 键盘事件处理
userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// 语音识别功能
let recognition = null;

// 初始化语音识别
function initSpeechRecognition() {
  if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'zh-CN';

    recognition.onstart = function () {
      console.log('语音识别开始...');
      updateRaiseHandButton(true);
    };

    recognition.onresult = function (event) {
      const transcript = event.results[0][0].transcript;
      console.log('识别结果:', transcript);
      userInput.value = transcript;
      updateRaiseHandButton(false);

      // 语音识别完成后自动发送消息
      setTimeout(() => {
        sendMessage();
      }, 500); // 延迟500ms确保文本已填入
    };

    recognition.onerror = function (event) {
      console.error('语音识别错误:', event.error);
      alert('语音识别失败: ' + event.error);
      updateRaiseHandButton(false);
    };

    recognition.onend = function () {
      console.log('语音识别结束');
      updateRaiseHandButton(false);
    };
  } else {
    console.error('浏览器不支持语音识别');
    alert('您的浏览器不支持语音识别功能');
  }
}

// 更新举手按钮状态
function updateRaiseHandButton(isListening) {
  const raiseHandBtn = document.querySelector('.raise-hand-btn');
  if (isListening) {
    raiseHandBtn.innerHTML = '<span class="btn-icon">🎤</span><span class="btn-text">正在听...</span>';
    raiseHandBtn.style.background = 'linear-gradient(135deg, #ff9800, #f57c00)';
    raiseHandBtn.disabled = true;
  } else {
    raiseHandBtn.innerHTML = '<span class="btn-icon">✋</span><span class="btn-text">举手</span>';
    raiseHandBtn.style.background = 'linear-gradient(135deg, #4CAF50, #45a049)';
    raiseHandBtn.disabled = false;
  }
}

// 举手功能
function raiseHand() {
  // 先暂停当前课件图片的语音播放
  pauseLesson();

  // 获取视频元素
  const videoPlayer = document.getElementById('video-player');

  // 如果视频存在且正在播放，则暂停视频
  if (videoPlayer && !videoPlayer.paused) {
    videoPlayer.pause();
    console.log('视频已暂停');
  }

  if (!recognition) {
    initSpeechRecognition();
  }

  if (recognition) {
    try {
      recognition.start();
    } catch (error) {
      console.error('启动语音识别失败:', error);
      alert('启动语音识别失败，请重试');
    }
  }
}

// 下课功能
function endClass() {
  // 准备对话历史数据
  const teacherResponses = chatHistory.filter(msg => msg.sender === 'bot').map(msg => msg.text).join('\n\n');
  const studentQuestions = chatHistory.filter(msg => msg.sender === 'user').map(msg => msg.text).join('\n\n');

  // 保存到localStorage
  localStorage.setItem('class_summary', '光学跃迁');
  localStorage.setItem('teacher_content', teacherResponses);
  localStorage.setItem('student_content', studentQuestions);

  // 直接跳转到课堂总结页面
  window.location.href = 'class-summary.html';
}

// 语音合成功能
let speechSynthesis = null;
let currentUtterance = null;
let teacherVoiceProfile = null; // 存储老师语音特征
let autoVoiceEnabled = true; // 自动播放语音开关
let voiceQueue = []; // 语音播放队列
let isPlayingVoice = false; // 是否正在播放语音

// 语音克隆配置
let voiceCloneConfig = {
  // 当前使用的平台
  currentPlatform: 'coze', // 只使用 Coze

  // Coze 配置
  coze: {
    apiKey: (localStorage.getItem('coze_api_key') || 'sat_nuvHSPQpEwcRWwpbmJlH1IRwJueUpZP9LiyCH0mZAjoiVg4IYtY4beWkFRz6kPom').trim(),
    baseUrl: 'https://api.coze.cn/v1',
    voiceId: '7484882022285049896', // 直接使用您提供的音色 ID
    isReady: true // 直接设置为可用状态
  }
};

// 语音克隆状态
let voiceCloningStatus = {
  isCloning: false,
  isReady: true, // 直接设置为可用
  voiceId: '7484882022285049896', // 直接使用音色 ID
  platform: 'coze'
};

// 初始化语音合成
function initSpeechSynthesis() {
  if ('speechSynthesis' in window) {
    speechSynthesis = window.speechSynthesis;
    console.log('语音合成功能已初始化');

    // 等待语音列表加载完成
    speechSynthesis.onvoiceschanged = function () {
      console.log('语音列表已加载');
      setupTeacherVoice();
    };
  } else {
    console.error('浏览器不支持语音合成');
  }
}

// 设置老师语音特征
function setupTeacherVoice() {
  const voices = speechSynthesis.getVoices();

  // 优先选择中文女声，模拟老师音色
  const preferredVoices = [
    // 中文女声
    voices.find(voice => voice.lang.includes('zh') && voice.name.includes('Female')),
    voices.find(voice => voice.lang.includes('zh') && voice.name.includes('女')),
    voices.find(voice => voice.lang.includes('zh') && voice.name.includes('Xiaoxiao')),
    voices.find(voice => voice.lang.includes('zh') && voice.name.includes('Yunxi')),
    // 中文声音
    voices.find(voice => voice.lang.includes('zh')),
    // 英文女声作为备选
    voices.find(voice => voice.lang.includes('en') && voice.name.includes('Female')),
    voices.find(voice => voice.lang.includes('en') && voice.name.includes('Samantha')),
    voices.find(voice => voice.lang.includes('en') && voice.name.includes('Victoria'))
  ];

  teacherVoiceProfile = preferredVoices.find(voice => voice) || voices[0];

  if (teacherVoiceProfile) {
    console.log('设置老师语音:', teacherVoiceProfile.name, teacherVoiceProfile.lang);
  } else {
    console.log('未找到合适的老师语音');
  }
}

// 播放老师语音
async function playTeacherVoice(text) {
  const trimmedText = text.trim();
  if (!trimmedText) return;

  // 检查是否已经在队列中，避免重复添加
  if (voiceQueue.some(item => item.trim() === trimmedText)) {
    console.log('句子已在队列中，跳过重复添加:', trimmedText.substring(0, 20) + '...');
    return;
  }

  // 添加到语音队列
  voiceQueue.push(trimmedText);
  console.log('添加句子到队列:', trimmedText.substring(0, 20) + '...', '队列长度:', voiceQueue.length);

  // 如果当前没有播放，开始播放队列
  if (!isPlayingVoice) {
    processVoiceQueue();
  }
}

// 处理语音播放队列
async function processVoiceQueue() {
  if (voiceQueue.length === 0) {
    isPlayingVoice = false;
    console.log('语音队列已清空，播放结束');
    return;
  }

  isPlayingVoice = true;
  const text = voiceQueue.shift();
  console.log('开始播放队列中的句子:', text.substring(0, 20) + '...', '剩余队列长度:', voiceQueue.length);

  // 优先使用克隆的语音
  if (voiceCloningStatus.isReady && voiceCloningStatus.voiceId) {
    try {
      await playClonedVoice(text);
      // 等待一小段时间后播放下一段
      setTimeout(() => {
        processVoiceQueue();
      }, 200);
    } catch (error) {
      console.error('克隆语音播放失败，使用默认语音:', error);
      await playDefaultVoice(text);
    }
  } else {
    await playDefaultVoice(text);
  }
}

// 播放默认语音（浏览器语音合成）
async function playDefaultVoice(text) {
  if (!speechSynthesis) {
    initSpeechSynthesis();
  }

  if (!speechSynthesis) {
    console.error('浏览器不支持语音合成');
    processVoiceQueue();
    return;
  }

  // 停止当前播放的语音
  if (currentUtterance) {
    speechSynthesis.cancel();
  }

  // 创建新的语音合成实例
  currentUtterance = new SpeechSynthesisUtterance(text);

  // 使用设置好的老师语音特征
  if (teacherVoiceProfile) {
    currentUtterance.voice = teacherVoiceProfile;
    currentUtterance.lang = teacherVoiceProfile.lang;
  } else {
    currentUtterance.lang = 'zh-CN';
  }

  // 设置语音参数
  currentUtterance.rate = 0.85;
  currentUtterance.pitch = 1.1;
  currentUtterance.volume = 1.0;

  // 播放事件处理
  currentUtterance.onstart = function () {
    console.log('开始播放语音段:', text.substring(0, 20) + '...');
  };

  currentUtterance.onend = function () {
    console.log('默认语音段播放结束');
    currentUtterance = null;
    // 继续播放队列中的下一段
    setTimeout(() => {
      processVoiceQueue();
    }, 100);
  };

  currentUtterance.onerror = function (event) {
    console.error('默认语音播放错误:', event.error);
    currentUtterance = null;
    // 继续播放队列中的下一段
    setTimeout(() => {
      processVoiceQueue();
    }, 100);
  };

  // 开始播放
  speechSynthesis.speak(currentUtterance);
}

// 播放克隆的语音
async function playClonedVoice(text) {
  const config = voiceCloneConfig.coze;

  if (!config.apiKey || !config.voiceId) {
    console.log('未配置 Coze，使用默认语音');
    throw new Error('未配置 Coze');
  }

  try {
    console.log('使用 Coze 克隆语音播放:', text);

    const response = await playCozeTTS(text, config);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Coze TTS 错误详情:', errorText);
      throw new Error(`Coze TTS 错误: ${response.status} - ${errorText}`);
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);

    // 播放音频
    const audio = new Audio(audioUrl);

    // 存储当前播放的音频对象，用于暂停功能
    window.currentPlayingAudio = audio;

    return new Promise((resolve, reject) => {
      audio.onended = function () {
        console.log('Coze 克隆语音播放结束，准备播放下一句');
        URL.revokeObjectURL(audioUrl);
        window.currentPlayingAudio = null;
        resolve();
      };

      audio.onerror = function (error) {
        console.error('Coze 克隆语音播放错误:', error);
        URL.revokeObjectURL(audioUrl);
        window.currentPlayingAudio = null;
        reject(error);
      };

      audio.play().catch(reject);
    });

  } catch (error) {
    console.error('Coze 克隆语音播放失败:', error);
    throw error;
  }
}

// Coze TTS 播放函数
async function playCozeTTS(text, config) {
  // 限制文本长度，避免超出 API 限制
  const maxLength = 1000; // 设置最大长度
  const truncatedText = text.length > maxLength ? text.substring(0, maxLength) + '...' : text;

  const requestBody = {
    speed: 0.9,
    voice_id: config.voiceId,
    response_format: 'mp3',
    input: truncatedText
  };

  const response = await fetch(`${config.baseUrl}/audio/speech`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(requestBody)
  });

  return response;
}

// 切换音频播放/暂停
function toggleAudioPlayback(text) {
  const playBtn = document.querySelector('.play-audio-btn');

  // 检查是否有正在播放的音频（Coze TTS）
  if (window.currentPlayingAudio && !window.currentPlayingAudio.paused) {
    // 暂停当前播放
    window.currentPlayingAudio.pause();
    playBtn.innerHTML = '<span class="btn-icon">🔊</span><span class="btn-text">播放语音</span>';
    playBtn.style.background = 'linear-gradient(135deg, #4CAF50, #45a049)';
    playBtn.disabled = false;
    console.log('音频已暂停');
  } else if (window.currentPlayingAudio && window.currentPlayingAudio.paused) {
    // 恢复播放
    window.currentPlayingAudio.play();
    playBtn.innerHTML = '<span class="btn-icon">⏸️</span><span class="btn-text">暂停</span>';
    playBtn.style.background = 'linear-gradient(135deg, #ff9800, #f57c00)';
    playBtn.disabled = false;
    console.log('音频已恢复播放');
  } else if (speechSynthesis && speechSynthesis.speaking) {
    // 暂停浏览器语音合成
    speechSynthesis.pause();
    playBtn.innerHTML = '<span class="btn-icon">🔊</span><span class="btn-text">播放语音</span>';
    playBtn.style.background = 'linear-gradient(135deg, #4CAF50, #45a049)';
    playBtn.disabled = false;
    console.log('浏览器语音合成已暂停');
  } else if (speechSynthesis && speechSynthesis.paused) {
    // 恢复浏览器语音合成
    speechSynthesis.resume();
    playBtn.innerHTML = '<span class="btn-icon">⏸️</span><span class="btn-text">暂停</span>';
    playBtn.style.background = 'linear-gradient(135deg, #ff9800, #f57c00)';
    playBtn.disabled = false;
    console.log('浏览器语音合成已恢复播放');
  } else {
    // 开始新的播放
    playTeacherVoice(text);
  }
}

// 更新播放按钮状态
function updatePlayButton(isPlaying) {
  const playBtn = document.querySelector('.play-audio-btn');
  if (playBtn) {
    if (isPlaying) {
      playBtn.innerHTML = '<span class="btn-icon">⏸️</span><span class="btn-text">暂停</span>';
      playBtn.style.background = 'linear-gradient(135deg, #ff9800, #f57c00)';
      playBtn.disabled = false; // 改为 false，允许点击暂停
    } else {
      playBtn.innerHTML = '<span class="btn-icon">🔊</span><span class="btn-text">播放语音</span>';
      playBtn.style.background = 'linear-gradient(135deg, #4CAF50, #45a049)';
      playBtn.disabled = false;
    }
  }
}

// 切换自动语音播放
function toggleAutoVoice() {
  autoVoiceEnabled = !autoVoiceEnabled;

  const voiceToggleBtn = document.getElementById('voice-toggle-btn');
  if (autoVoiceEnabled) {
    voiceToggleBtn.classList.remove('muted');
    voiceToggleBtn.innerHTML = '<span class="btn-icon">🔊</span>';
    voiceToggleBtn.title = '自动播放语音（已开启）';
    console.log('自动语音播放已开启');
  } else {
    voiceToggleBtn.classList.add('muted');
    voiceToggleBtn.innerHTML = '<span class="btn-icon">🔇</span>';
    voiceToggleBtn.title = '自动播放语音（已关闭）';
    console.log('自动语音播放已关闭');
  }

  // 保存设置到localStorage
  localStorage.setItem('autoVoiceEnabled', autoVoiceEnabled);
}

// 显示语音克隆配置
function showVoiceCloneConfig() {
  const modal = document.getElementById('voice-clone-config-modal');
  const platformSelect = document.getElementById('platform-select');

  // 设置默认选择 Coze
  platformSelect.value = 'coze';

  // 显示对应的配置界面
  switchPlatform();

  modal.style.display = 'block';
}

// 隐藏语音克隆配置
function hideVoiceCloneConfig() {
  const modal = document.getElementById('voice-clone-config-modal');
  modal.style.display = 'none';
}

// 切换平台
function switchPlatform() {
  const platformSelect = document.getElementById('platform-select');
  const platformConfigs = document.querySelectorAll('.platform-config');
  const instructions = document.getElementById('voice-instructions');

  const selectedPlatform = platformSelect.value;

  // 隐藏所有平台配置
  platformConfigs.forEach(config => config.style.display = 'none');

  // 显示选中的平台配置
  const selectedConfig = document.getElementById(`${selectedPlatform}-config`);
  if (selectedConfig) {
    selectedConfig.style.display = 'block';
  }

  // 更新说明文字
  const instructionsMap = {
    'coze': `Coze 语音合成使用说明：
1. 系统已配置好 Coze API Key 和音色 ID
2. AI 老师将直接使用 Coze 平台的音色回答问题
3. 无需上传视频进行语音克隆
4. 音色 ID: 7484882022285049896

注意：Coze 提供高质量的语音合成服务，完全免费使用`
  };

  instructions.value = instructionsMap[selectedPlatform] || '';
}

// 保存语音克隆配置
function saveVoiceCloneConfig() {
  const platformSelect = document.getElementById('platform-select');
  const selectedPlatform = platformSelect.value;

  // 获取对应平台的配置
  const config = voiceCloneConfig[selectedPlatform];
  let isValid = true;

  // 验证配置
  switch (selectedPlatform) {
    case 'coze':
      const apiKey = document.getElementById('coze-api-key').value.trim();
      if (!apiKey) {
        alert('请输入 Coze API Key');
        isValid = false;
      } else {
        config.apiKey = apiKey;
      }
      break;
  }

  if (!isValid) return;

  // 保存配置
  voiceCloneConfig.currentPlatform = selectedPlatform;

  // 保存到localStorage
  localStorage.setItem('voiceCloneConfig', JSON.stringify(voiceCloneConfig));

  // 检查是否有已保存的克隆语音ID
  const savedVoiceId = localStorage.getItem('cozeVoiceId');
  if (savedVoiceId && savedVoiceId.trim() !== '') {
    config.voiceId = savedVoiceId;
    voiceCloningStatus.voiceId = savedVoiceId;
    voiceCloningStatus.isReady = true;
    voiceCloningStatus.platform = selectedPlatform;
    console.log(`恢复已保存的 Coze 克隆语音ID:`, savedVoiceId);
  } else {
    // 如果没有保存的音色 ID，使用预设的
    config.voiceId = '7484882022285049896';
    voiceCloningStatus.voiceId = '7484882022285049896';
    voiceCloningStatus.isReady = true;
    voiceCloningStatus.platform = selectedPlatform;
    console.log(`使用预设的 Coze 音色 ID:`, config.voiceId);
  }

  hideVoiceCloneConfig();
  alert(`Coze 配置已保存！AI 老师将使用 Coze 平台的音色回答问题。`);
}

// 页面加载时初始化
// === 课件图片 + 克隆语音：上传图片 → 预生成讲稿和语音 → 上课顺序播放 ===
const lessonImageInput = document.getElementById('lesson-image-input');
const lessonImageViewer = document.getElementById('lesson-image-viewer');
const lessonStatus = document.getElementById('lesson-status');
const lessonProgress = document.getElementById('lesson-progress');
const lessonProgressBar = document.getElementById('lesson-progress-bar');
const lessonPauseBtn = document.getElementById('lesson-pause-btn');

let lessonSlides = [];      // { file, imgUrl, scriptText, audioUrl, audioObj, ready }
let lessonIndex = 0;
let lessonPreparing = false;
let lessonPlaying = false;
let lessonStopRequested = false;

function updateLessonProgress(ratio) {
  if (!lessonProgress || !lessonProgressBar) return;
  const clamped = Math.max(0, Math.min(1, ratio));
  lessonProgress.style.display = clamped > 0 && clamped < 1 ? 'block' : (clamped === 1 ? 'block' : 'none');
  lessonProgressBar.style.width = `${clamped * 100}%`;
}

function updateLessonPauseButton() {
  if (!lessonPauseBtn) return;
  if (lessonPlaying) {
    lessonPauseBtn.innerHTML = '<span class="btn-icon">⏸️</span><span class="btn-text">暂停</span>';
  } else {
    lessonPauseBtn.innerHTML = '<span class="btn-icon">▶️</span><span class="btn-text">继续</span>';
  }
}

function selectLessonImages() {
  if (lessonImageInput) {
    lessonImageInput.click();
  }
}

if (lessonImageInput) {
  lessonImageInput.addEventListener('change', () => {
    // 清理旧资源
    lessonSlides.forEach(it => {
      if (it.imgUrl) URL.revokeObjectURL(it.imgUrl);
      if (it.audioUrl) URL.revokeObjectURL(it.audioUrl);
    });
    lessonSlides = [];
    lessonIndex = 0;
    lessonPreparing = false;
    lessonPlaying = false;
    lessonStopRequested = false;

    const files = lessonImageInput.files ? Array.from(lessonImageInput.files) : [];
    if (!files.length) {
      if (lessonImageViewer) lessonImageViewer.src = '';
      if (lessonStatus) lessonStatus.textContent = '未选择课件图片';
      updateLessonProgress(0);
      return;
    }

    lessonSlides = files.map(f => ({
      file: f,
      imgUrl: URL.createObjectURL(f),
      scriptText: '',
      audioUrl: '',
      audioObj: null,
      ready: false
    }));

    lessonIndex = 0;
    if (lessonImageViewer) lessonImageViewer.src = lessonSlides[0].imgUrl;
    if (lessonStatus) {
      lessonStatus.textContent = `已选择 ${lessonSlides.length} 张图片，正在预生成讲稿和语音...`;
    }

    // 选择图片之后立刻开始预生成，用户点击“上课”时就直接播放
    prepareLessonSlides().catch(err => {
      console.error('预生成失败:', err);
      if (lessonStatus) lessonStatus.textContent = '预生成失败，请重试';
      updateLessonProgress(0);
    });

    updateLessonPauseButton();
  });
}

async function uploadLessonImageToCoze(file) {
  const form = new FormData();
  form.append('file', file);

  const res = await fetch('https://api.coze.cn/v1/files/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`文件上传失败: ${res.status} ${res.statusText} ${txt}`);
  }
  const json = await res.json();
  const fileId = json?.data?.id;
  if (!fileId) throw new Error('文件上传成功但未返回 file_id');
  return fileId;
}

async function generateLessonScript(fileId, promptText) {
  // 注意：这里不用聊天页的 WORKFLOW_ID，而是专门的“图片讲稿”对话流 IMAGE_LESSON_WORKFLOW_ID
  const res = await fetch(IMAGE_LESSON_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream'
    },
    body: JSON.stringify({
      parameters: {
        input: JSON.stringify({ file_id: fileId, prompt: promptText })
      },
      additional_messages: [
        {
          content_type: 'text',
          role: 'user',
          type: 'question',
          content: promptText
        }
      ],
      workflow_id: IMAGE_LESSON_WORKFLOW_ID
    })
  });

  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => '');
    throw new Error(`对话流错误: ${res.status} ${res.statusText} ${txt}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  const seen = new Set();

  const processLine = (line) => {
    const raw0 = line.replace(/\r$/, '');
    const raw = raw0.trimStart();
    if (!raw.startsWith('data:')) return;
    let payload = raw.replace(/^data:\s*/, '');
    if (!payload || payload === '[DONE]') return;

    try {
      const data = JSON.parse(payload);
      if (data && data.code && data.code !== 0) {
        console.error('lesson script API error:', data);
        return;
      }

      if (data && data.content) {
        let textPart = '';
        try {
          const maybe = JSON.parse(data.content);
          if (maybe && typeof maybe === 'object' && 'output' in maybe) {
            textPart = String(maybe.output || '');
          } else {
            textPart = String(data.content);
          }
        } catch (_) {
          textPart = String(data.content);
        }

        if (
          textPart &&
          (textPart.includes('msg_type') ||
            textPart.includes('generate_answer_finish') ||
            textPart.includes('FinData') ||
            textPart.includes('"finish_reason"') ||
            textPart.includes('from_module') ||
            textPart.includes('from_unit'))
        ) {
          return;
        }

        if (textPart && textPart.trim()) {
          const key = `${fullText.length}_${textPart.trim()}`;
          if (!seen.has(key) && !seen.has(textPart.trim())) {
            seen.add(key);
            seen.add(textPart.trim());
            fullText += textPart;
          }
        }
      }
    } catch (e) {
      console.log('lesson script SSE parse fail:', raw, e);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) processLine(line);
  }
  if (buffer) {
    const rest = buffer.split('\n');
    for (const line of rest) processLine(line);
  }

  return String(fullText || '').trim();
}

async function prepareLessonSlides() {
  if (!lessonSlides.length) {
    alert('请先点击“上传图片”选择课件图片。');
    return;
  }

  const promptText =
    '输出对于这张图片的讲稿，不需要别的内容，我只需要讲稿\\n不要给我讲述这张图片怎么怎么样，直接输出讲稿，我只需要讲稿';

  lessonPreparing = true;
  lessonStopRequested = false;
  if (lessonStatus) {
    lessonStatus.textContent = `开始预生成 ${lessonSlides.length} 张图片的讲稿和语音...`;
  }

  for (let i = 0; i < lessonSlides.length; i++) {
    if (lessonStopRequested) break;
    const item = lessonSlides[i];

    if (lessonStatus) {
      lessonStatus.textContent = `第 ${i + 1}/${lessonSlides.length} 张：上传图片...`;
    }
    const fileId = await uploadLessonImageToCoze(item.file);
    if (lessonStopRequested) break;

    if (lessonStatus) {
      lessonStatus.textContent = `第 ${i + 1}/${lessonSlides.length} 张：生成讲稿...`;
    }
    const script = await generateLessonScript(fileId, promptText);
    if (lessonStopRequested) break;

    if (lessonStatus) {
      lessonStatus.textContent = `第 ${i + 1}/${lessonSlides.length} 张：生成语音...`;
    }
    const cfg = voiceCloneConfig.coze;
    const resp = await playCozeTTS(script, cfg);
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.error('lesson TTS error:', resp.status, errText);
      continue;
    }
    const audioBlob = await resp.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    const audioObj = new Audio(audioUrl);

    item.scriptText = script;
    item.audioUrl = audioUrl;
    item.audioObj = audioObj;
    item.ready = true;

    if (lessonStatus) {
      lessonStatus.textContent = `已完成 ${i + 1}/${lessonSlides.length} 张的讲稿和语音生成`;
    }

    updateLessonProgress((i + 1) / lessonSlides.length);
  }

  lessonPreparing = false;

  if (lessonStopRequested) {
    if (lessonStatus) lessonStatus.textContent = '已停止预生成';
    updateLessonProgress(0);
  } else if (lessonSlides.some(s => s.ready)) {
    if (lessonStatus) lessonStatus.textContent = '预生成完成，点击“上课”开始播放';
    updateLessonProgress(1);
  } else {
    if (lessonStatus) lessonStatus.textContent = '预生成失败，请重试';
    updateLessonProgress(0);
  }
}

function pauseLesson() {
  lessonPlaying = false;
  const item = lessonSlides[lessonIndex];
  if (item && item.audioObj) {
    try {
      item.audioObj.pause();
    } catch (e) {
      console.error('pause lesson audio error:', e);
    }
  }
  if (lessonStatus) {
    lessonStatus.textContent = `已暂停：第 ${lessonIndex + 1}/${lessonSlides.length} 张`;
  }
  updateLessonPauseButton();
}

function resumeLesson() {
  const item = lessonSlides[lessonIndex];
  if (!item || !item.audioObj) return;

  lessonPlaying = true;
  if (lessonImageViewer) lessonImageViewer.src = item.imgUrl;
  try {
    item.audioObj.play().catch(err => {
      console.error('resume lesson audio error:', err);
    });
  } catch (e) {
    console.error('resume lesson audio error:', e);
  }

  updateLessonPauseButton();
}

function playLessonFromCurrent() {
  const item = lessonSlides[lessonIndex];
  if (!item || !item.audioObj) return;

  if (lessonImageViewer) lessonImageViewer.src = item.imgUrl;
  if (lessonStatus) {
    lessonStatus.textContent = `上课中：第 ${lessonIndex + 1}/${lessonSlides.length} 张`;
  }

  try {
    item.audioObj.currentTime = 0;
    item.audioObj.play().catch(err => {
      console.error('lesson play error:', err);
    });

    item.audioObj.onended = () => {
      if (!lessonPlaying) return;
      if (lessonIndex < lessonSlides.length - 1) {
        lessonIndex += 1;
        playLessonFromCurrent();
      } else {
        lessonPlaying = false;
        if (lessonStatus) lessonStatus.textContent = '本次课件播放结束';
        updateLessonPauseButton();
      }
    };
  } catch (e) {
    console.error('lesson audio play failed:', e);
  }
}

async function startLesson() {
  if (!lessonSlides.length) {
    alert('请先上传课件图片');
    return;
  }
  if (!lessonSlides.some(s => s.ready)) {
    await prepareLessonSlides();
  }
  if (!lessonSlides.some(s => s.ready)) return;

  lessonPlaying = true;
  lessonIndex = 0;
  playLessonFromCurrent();
  updateLessonPauseButton();
}

function toggleLessonPlayPause() {
  if (!lessonSlides.length) {
    alert('请先上传课件图片');
    return;
  }
  if (!lessonSlides.some(s => s.ready)) {
    // 还没预生成完，先提示一下
    alert('图片讲稿和语音仍在预生成中，请稍后再试。');
    return;
  }

  if (lessonPlaying) {
    pauseLesson();
  } else {
    resumeLesson();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadChatHistory();

  // 恢复主题设置
  const savedTheme = localStorage.getItem('theme');
  if (savedTheme === 'dark') {
    document.body.classList.add('dark-theme');
  }

  // 恢复语音设置
  const savedAutoVoice = localStorage.getItem('autoVoiceEnabled');
  if (savedAutoVoice !== null) {
    autoVoiceEnabled = savedAutoVoice === 'true';
  }

  // 恢复语音克隆配置
  const savedVoiceCloneConfig = localStorage.getItem('voiceCloneConfig');
  console.log('初始音色 ID:', voiceCloneConfig.coze.voiceId);

  if (savedVoiceCloneConfig) {
    try {
      const config = JSON.parse(savedVoiceCloneConfig);
      console.log('从 localStorage 恢复的配置:', config);

      // 合并配置，但保留预设的音色 ID
      voiceCloneConfig = {
        ...voiceCloneConfig,
        ...config,
        coze: {
          ...voiceCloneConfig.coze,
          ...config.coze,
          // 确保音色 ID 不被覆盖
          voiceId: config.coze?.voiceId || voiceCloneConfig.coze.voiceId
        }
      };
      console.log('恢复语音合成配置:', config.currentPlatform);
      console.log('合并后的音色 ID:', voiceCloneConfig.coze.voiceId);
    } catch (e) {
      console.error('恢复语音合成配置失败:', e);
    }
  }

  // 确保音色 ID 存在
  if (!voiceCloneConfig.coze.voiceId) {
    voiceCloneConfig.coze.voiceId = '7484882022285049896';
    voiceCloningStatus.voiceId = '7484882022285049896';
  }

  // 确保语音克隆状态正确
  voiceCloningStatus.isReady = true;
  voiceCloningStatus.platform = 'coze';
  voiceCloningStatus.voiceId = voiceCloneConfig.coze.voiceId;

  console.log('Coze 语音合成已准备就绪，音色 ID:', voiceCloneConfig.coze.voiceId);

  // 初始化语音识别
  initSpeechRecognition();

  // 初始化语音合成
  initSpeechSynthesis();

  // 更新语音设置按钮状态
  setTimeout(() => {
    const voiceToggleBtn = document.getElementById('voice-toggle-btn');
    if (voiceToggleBtn) {
      if (autoVoiceEnabled) {
        voiceToggleBtn.classList.remove('muted');
        voiceToggleBtn.innerHTML = '<span class="btn-icon">🔊</span>';
        voiceToggleBtn.title = '自动播放语音（已开启）';
      } else {
        voiceToggleBtn.classList.add('muted');
        voiceToggleBtn.innerHTML = '<span class="btn-icon">🔇</span>';
        voiceToggleBtn.title = '自动播放语音（已关闭）';
      }
    }
  }, 100);
});