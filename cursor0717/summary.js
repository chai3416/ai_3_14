// 返回功能
function goBack() {
  window.history.back();
}

// 跳转到建议页面
function goSuggestion() {
  window.location.href = 'suggestion.html';
}

// 开始自测功能
async function startSelfTest() {
  const teacherTextarea = document.getElementById('teacher-content');
  
  localStorage.removeItem('question_history');
  console.log('已清除之前的问答历史记录，重新开始记录');
  
  const API_URL = 'https://api.coze.cn/v1/workflow/stream_run';
  const API_KEY = (localStorage.getItem('coze_api_key') || 'sat_nuvHSPQpEwcRWwpbmJlH1IRwJueUpZP9LiyCH0mZAjoiVg4IYtY4beWkFRz6kPom').trim();
  const WORKFLOW_ID = (localStorage.getItem('coze_selftest_workflow_id') || '7535454942850646050').trim();
  
  console.log('调用自测工作流...');
  
  const result = await streamWorkflowResponse(
    API_URL, 
    API_KEY, 
    WORKFLOW_ID, 
    '光学跃迁', 
    teacherTextarea,
    '正在生成自测内容，请稍候...'
  );
  
  if (result) {
    localStorage.setItem('teacher_content', result);
    document.getElementById('student-content').value = '';
    console.log('自测内容生成成功:', result);
  }
}

// 下一题功能
async function startAnswering() {
  const teacherTextarea = document.getElementById('teacher-content');
  const studentTextarea = document.getElementById('student-content');
  
  // 保存当前题目和回答到历史记录
  const currentQuestion = teacherTextarea.value;
  const currentAnswer = studentTextarea.value;
  
  if (currentQuestion.trim() && currentAnswer.trim()) {
    let questionHistory = JSON.parse(localStorage.getItem('question_history') || '[]');
    questionHistory.push({
      question: currentQuestion,
      answer: currentAnswer,
      timestamp: new Date().toISOString()
    });
    localStorage.setItem('question_history', JSON.stringify(questionHistory));
    console.log('保存问答对:', { question: currentQuestion, answer: currentAnswer });
  }
  
  // 清空输入区域
  studentTextarea.value = '';
  
  const API_URL = 'https://api.coze.cn/v1/workflow/stream_run';
  const API_KEY = (localStorage.getItem('coze_api_key') || 'sat_nuvHSPQpEwcRWwpbmJlH1IRwJueUpZP9LiyCH0mZAjoiVg4IYtY4beWkFRz6kPom').trim();
  const WORKFLOW_ID = (localStorage.getItem('coze_selftest_workflow_id') || '7535454942850646050').trim();
  
  console.log('调用下一题工作流...');
  
  const result = await streamWorkflowResponse(
    API_URL, 
    API_KEY, 
    WORKFLOW_ID, 
    '光学跃迁', 
    teacherTextarea,
    '正在生成下一题内容，请稍候...'
  );
  
  if (result) {
    localStorage.setItem('teacher_content', result);
    console.log('下一题内容生成成功:', result);
  }
}

// 提交功能
function submit() {
  const classSummary = document.getElementById('class-summary').value;
  const teacherContent = document.getElementById('teacher-content').value;
  const studentContent = document.getElementById('student-content').value;
  
  if (teacherContent.trim() && studentContent.trim()) {
    let questionHistory = JSON.parse(localStorage.getItem('question_history') || '[]');
    questionHistory.push({
      question: teacherContent,
      answer: studentContent,
      timestamp: new Date().toISOString()
    });
    localStorage.setItem('question_history', JSON.stringify(questionHistory));
    console.log('保存最后一题问答对:', { question: teacherContent, answer: studentContent });
  }
  
  if (!classSummary.trim() && !teacherContent.trim() && !studentContent.trim()) {
    alert('请至少填写一个区域的内容');
    return;
  }
  
  localStorage.setItem('class_summary', classSummary);
  localStorage.setItem('teacher_content', teacherContent);
  localStorage.setItem('student_content', studentContent);
  
  window.location.href = 'score.html';
}

// 立即显示函数（无延迟）
function displayTextImmediately(text, outputElement) {
  outputElement.value += text;
  // 自动滚动到底部
  outputElement.scrollTop = outputElement.scrollHeight;
}

// 通用流式处理函数（真正的实时流式输出）
async function streamWorkflowResponse(apiUrl, apiKey, workflowId, input, outputElement, placeholder = '正在生成内容，请稍候...') {
  // 清空输出元素并显示占位符
  outputElement.value = placeholder;
  
  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify({
        parameters: {
          input: input
        },
        workflow_id: workflowId
      })
    });

    console.log('流式响应状态:', res.status);

    if (!res.ok) {
      const errorText = await res.text();
      console.error('API 错误:', res.status, errorText);
      
      // 清空占位符并显示错误
      outputElement.value = '';
      
      if (res.status === 401) {
        const hint = '未配置或无效的 Coze API Key。请在控制台执行: localStorage.setItem(\'coze_api_key\', \'sat_xxx\') 然后刷新页面。';
        outputElement.value = `生成失败: 需要有效的API凭证。\n${hint}`;
      } else {
        outputElement.value = `生成失败: API错误 ${res.status}`;
      }
      return null;
    }

    // 清空占位符，开始显示实际内容
    outputElement.value = '';

    // 只使用流式处理，基于 main.js 的最新逻辑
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
            outputElement.value += `API错误: ${data.code} - ${data.msg}`;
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
                displayTextImmediately(filtered, outputElement);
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
        outputElement.value += '未获取到内容';
        return null;
      }

      console.log('流式处理完成，内容长度:', reply.length);
      return reply;
    }

    // 如果流式处理失败，显示错误信息
    console.error('流式处理失败，无法获取响应');
    outputElement.value += '[流式处理失败，请重试]';
    return null;

  } catch (error) {
    console.error('生成内容失败:', error);
    // 清空占位符并显示错误
    outputElement.value = '';
    outputElement.value += `生成失败: ${error.message}`;
    return null;
  }
}

// 调用工作流生成课堂总结（使用统一的流式处理）
async function generateClassSummary() {
  const classSummaryTextarea = document.getElementById('class-summary');
  // 使用正确的工作流流式端点
  const API_URL = 'https://api.coze.cn/v1/workflow/stream_run';
  const API_KEY = (localStorage.getItem('coze_api_key') || 'sat_nuvHSPQpEwcRWwpbmJlH1IRwJueUpZP9LiyCH0mZAjoiVg4IYtY4beWkFRz6kPom').trim();
  const WORKFLOW_ID = (localStorage.getItem('coze_summary_workflow_id') || '7535375671633461263').trim();
  
  console.log('调用课堂总结工作流...');
  
  const result = await streamWorkflowResponse(
    API_URL, 
    API_KEY, 
    WORKFLOW_ID, 
    '光学跃迁', 
    classSummaryTextarea,
    '正在生成课堂总结，请稍候...'
  );
  
  if (result) {
    localStorage.setItem('class_summary', result);
    console.log('课堂总结生成成功:', result);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  console.log('课堂总结页面已加载');
  const savedClassSummary = localStorage.getItem('class_summary');
  if (savedClassSummary) {
    document.getElementById('class-summary').value = savedClassSummary;
  }
  document.getElementById('teacher-content').value = '';
  document.getElementById('student-content').value = '';
  const textareas = document.querySelectorAll('textarea');
  textareas.forEach(textarea => {
    textarea.addEventListener('input', function() { localStorage.setItem(this.id, this.value); });
  });
  if (savedClassSummary === '光学跃迁') { generateClassSummary(); }
}); 