// DOM 元素
const inputText = document.getElementById('inputText');
const outputText = document.getElementById('outputText');
const statusElement = document.getElementById('status');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');

// API 配置 - 使用新的工作流
const API_URL = 'https://api.coze.cn/v1/workflows/chat';
const API_KEY = (localStorage.getItem('coze_api_key') || 'sat_nuvHSPQpEwcRWwpbmJlH1IRwJueUpZP9LiyCH0mZAjoiVg4IYtY4beWkFRz6kPom').trim();
const WORKFLOW_ID = '7550657862750634018';

// 语音识别相关变量
let recognition = null;
let isRecording = false;
let currentInput = ''; // 存储当前语音输入的内容

// 初始化语音识别
function initSpeechRecognition() {
  if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'zh-CN';

    recognition.onstart = function () {
      console.log('语音识别开始...');
      isRecording = true;
      updateRecordingStatus(true);
    };

    recognition.onresult = function (event) {
      const transcript = event.results[0][0].transcript;
      console.log('识别结果:', transcript);

      // 将识别结果显示在输入框中
      inputText.value = transcript;

      isRecording = false;
      updateRecordingStatus(false);
      statusElement.textContent = `✅ 语音识别完成："${transcript}"，点击"提问"按钮获取回答`;
      statusElement.className = 'status-indicator';
    };

    recognition.onerror = function (event) {
      console.error('语音识别错误:', event.error);
      let errorMsg = '❌ 语音识别失败';
      switch (event.error) {
        case 'no-speech':
          errorMsg = '❌ 未检测到语音，请重试';
          break;
        case 'audio-capture':
          errorMsg = '❌ 无法访问麦克风，请检查权限';
          break;
        case 'not-allowed':
          errorMsg = '❌ 麦克风权限被拒绝，请允许访问麦克风';
          break;
        default:
          errorMsg = `❌ 语音识别失败: ${event.error}`;
      }
      statusElement.textContent = errorMsg;
      statusElement.className = 'status-indicator';
      isRecording = false;
      updateRecordingStatus(false);
    };

    recognition.onend = function () {
      console.log('语音识别结束');
      isRecording = false;
      updateRecordingStatus(false);
    };
  } else {
    console.error('浏览器不支持语音识别');
    statusElement.textContent = '您的浏览器不支持语音识别功能';
  }
}

// 开始录音
function startRecording() {
  if (!recognition) {
    initSpeechRecognition();
  }

  if (recognition && !isRecording) {
    try {
      recognition.start();
    } catch (error) {
      console.error('启动语音识别失败:', error);
      statusElement.textContent = '启动语音识别失败，请重试';
    }
  }
}

// 停止录音
function stopRecording() {
  if (recognition && isRecording) {
    recognition.stop();
  }
}

// 清空输入
function clearInput() {
  inputText.value = '';
  outputText.value = `AI助手正在待命中...

请点击上方"开始录音"说出您的问题，或在文本框中直接输入，我将为您提供：
• 专业的教学建议
• 实用的课堂管理方法  
• 学生心理分析
• 教学资源推荐

让我们开始对话吧！`;
  statusElement.textContent = '🗑️ 已清空，可以重新开始提问';
  statusElement.className = 'status-indicator';
}

// 更新录音状态
function updateRecordingStatus(recording) {
  if (recording) {
    statusElement.textContent = '🎙️ 正在录音中，请清晰说出您的问题...';
    statusElement.className = 'status-indicator recording';
    startBtn.disabled = true;
    stopBtn.disabled = false;
    startBtn.innerHTML = '🎙️ 录音中...';
  } else {
    statusElement.textContent = '点击"开始录音"开始语音输入，或在下方文本框直接输入问题';
    statusElement.className = 'status-indicator';
    startBtn.disabled = false;
    stopBtn.disabled = true;
    startBtn.innerHTML = '🎙️ 开始录音';
  }
}

// 立即显示函数（无延迟）
function displayTextImmediately(text, outputElement) {
  outputElement.value += text;
  // 自动滚动到底部
  outputElement.scrollTop = outputElement.scrollHeight;
}

// 提问函数（新增）
async function askQuestion() {
  const input = inputText.value.trim();
  if (!input) {
    statusElement.textContent = '❓ 请输入问题或使用语音录音';
    return;
  }

  await generateResponse(input);
}

// 生成回答
async function generateResponse(userInput) {
  const input = userInput || inputText.value.trim();
  if (!input) {
    statusElement.textContent = '❓ 请输入问题或使用语音录音';
    return;
  }

  // 清空输出区域
  outputText.value = '';
  statusElement.textContent = '🤖 AI正在思考中，请稍候...';

  try {
    console.log('发送请求到课后小助手工作流...');
    console.log('用户问题:', input);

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
        const hint = '未配置或无效的 Coze API Key。请在控制台执行: localStorage.setItem(\'coze_api_key\', \'sat_xxx\') 然后刷新页面。';
        outputText.value = `生成失败: 需要有效的API凭证。\n${hint}`;
      } else {
        outputText.value = `生成失败: API错误 ${res.status}`;
      }
      statusElement.textContent = '生成失败';
      return;
    }

    // 流式处理响应
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let reply = '';
      let processedHashes = new Set();

      const processLine = async (line) => {
        const raw0 = line.replace(/\r$/, '');
        const raw = raw0.trimStart();
        if (!raw.startsWith('data:')) return;
        let payload = raw.replace(/^data:\s*/, '');
        if (payload.startsWith('data:')) payload = payload.slice(5).trimStart();

        // 跳过空数据和结束标记
        if (!payload || payload === '[DONE]') return;

        try {
          const data = JSON.parse(payload);

          // 处理错误响应
          if (data && data.code && data.code !== 0) {
            console.error('API返回错误:', data);
            outputText.value += `API错误: ${data.code} - ${data.msg}`;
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
                // 过滤 * 和 # 符号
                const filtered = textPart.replace(/[*#]/g, '');

                // 立即显示，无延迟
                displayTextImmediately(filtered, outputText);
                console.log('✓ 添加新文本:', textPart.substring(0, 30) + '...');
              } else {
                console.log('✗ 跳过重复内容:', textPart.substring(0, 30) + '...');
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
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) await processLine(line);
      }

      // 处理残余行
      if (buffer) {
        const rest = buffer.split('\n');
        for (const line of rest) await processLine(line);
      }

      if (!reply) {
        outputText.value += '未获取到内容';
        statusElement.textContent = '生成完成，但未获取到内容';
        return;
      }

      console.log('流式处理完成，内容长度:', reply.length);
      statusElement.textContent = '✅ 回答生成完成！您可以继续提问或使用语音输入';
    } else {
      // 如果流式处理失败，显示错误信息
      console.error('流式处理失败，无法获取响应');
      outputText.value += '[流式处理失败，请重试]';
      statusElement.textContent = '生成失败';
    }

  } catch (error) {
    console.error('生成内容失败:', error);
    outputText.value = `生成失败: ${error.message}`;
    statusElement.textContent = '生成失败';
  }
}

// 键盘事件处理
inputText.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) {
    e.preventDefault();
    askQuestion();
  }
});

// 页面加载时初始化
document.addEventListener('DOMContentLoaded', () => {
  console.log('课后小助手页面已加载');

  // 初始化语音识别
  initSpeechRecognition();

  // 设置初始状态
  updateRecordingStatus(false);

  // 添加提示信息
  statusElement.textContent = '🎯 欢迎使用课后小助手！您可以语音录音或直接输入文字提问';
});