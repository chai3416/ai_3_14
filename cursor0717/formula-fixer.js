/**
 * 数学公式修复工具
 * 自动检测和修复常见的公式乱码问题
 */

class FormulaFixer {
  constructor() {
    this.patterns = [
      // \(...\) 转换为 $...$
      {
        regex: /\\\\?\([^)]+\\\\?\)/g,
        replacement: (match) => {
          const formula = match.replace(/\\\\?\(/g, '').replace(/\\\\?\)/g, '');
          return `$${formula}$`;
        },
        description: '修复 \\(...\\) 语法'
      },
      
      // \[...\] 转换为 $$...$$
      {
        regex: /\\\\?\[[^\]]+\\\\?\]/g,
        replacement: (match) => {
          const formula = match.replace(/\\\\?\[/g, '').replace(/\\\\?\]/g, '');
          return `$$${formula}$$`;
        },
        description: '修复 \\[...\\] 语法'
      },
      
      // 修复常见的转义字符问题
      {
        regex: /\\\\([a-zA-Z]+)/g,
        replacement: '\\$1',
        description: '修复双反斜杠转义'
      },
      
      // 修复常见的数学符号
      {
        regex: /&lt;/g,
        replacement: '<',
        description: '修复小于号'
      },
      {
        regex: /&gt;/g,
        replacement: '>',
        description: '修复大于号'
      },
      {
        regex: /&amp;/g,
        replacement: '&',
        description: '修复和号'
      }
    ];
    
    this.commonFormulas = {
      // 物理公式
      'F = ma': '$F = ma$',
      'E = mc²': '$E = mc^2$',
      'E = mc^2': '$E = mc^2$',
      'F = G(m₁m₂)/r²': '$F = G\\frac{m_1 m_2}{r^2}$',
      'F = Gm₁m₂/r²': '$F = G\\frac{m_1 m_2}{r^2}$',
      
      // 数学公式
      'x = (-b ± √(b²-4ac))/2a': '$x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$',
      'a² + b² = c²': '$a^2 + b^2 = c^2$',
      'e^(iπ) + 1 = 0': '$e^{i\\pi} + 1 = 0$',
      
      // 统计公式
      'σ² = Σ(x-μ)²/N': '$\\sigma^2 = \\frac{\\sum(x-\\mu)^2}{N}$',
      'P(A|B) = P(B|A)P(A)/P(B)': '$P(A|B) = \\frac{P(B|A) \\cdot P(A)}{P(B)}$'
    };
  }

  /**
   * 修复文本中的数学公式
   * @param {string} text - 包含公式的文本
   * @returns {string} 修复后的文本
   */
  fixFormulas(text) {
    let fixedText = text;
    let fixCount = 0;
    
    console.log('开始修复公式，原始文本:', text);
    
    // 应用所有修复模式
    this.patterns.forEach(pattern => {
      const beforeCount = (fixedText.match(pattern.regex) || []).length;
      
      if (typeof pattern.replacement === 'function') {
        fixedText = fixedText.replace(pattern.regex, pattern.replacement);
      } else {
        fixedText = fixedText.replace(pattern.regex, pattern.replacement);
      }
      
      const afterCount = (fixedText.match(pattern.regex) || []).length;
      const fixed = beforeCount - afterCount;
      
      if (fixed > 0) {
        console.log(`${pattern.description}: 修复了 ${fixed} 个问题`);
        fixCount += fixed;
      }
    });
    
    // 应用常见公式替换
    Object.entries(this.commonFormulas).forEach(([broken, fixed]) => {
      if (fixedText.includes(broken)) {
        fixedText = fixedText.replace(new RegExp(this.escapeRegex(broken), 'g'), fixed);
        console.log(`替换常见公式: ${broken} → ${fixed}`);
        fixCount++;
      }
    });
    
    if (fixCount > 0) {
      console.log(`总共修复了 ${fixCount} 个公式问题`);
      console.log('修复后文本:', fixedText);
    }
    
    return fixedText;
  }

  /**
   * 转义正则表达式特殊字符
   * @param {string} string - 要转义的字符串
   * @returns {string} 转义后的字符串
   */
  escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * 检测文本是否包含可能的公式乱码
   * @param {string} text - 要检测的文本
   * @returns {boolean} 是否包含乱码
   */
  hasFormulaIssues(text) {
    const issuePatterns = [
      /\\\\?\([^)]*\\\\?\)/,  // \(...\) 模式
      /\\\\?\[[^\]]*\\\\?\]/, // \[...\] 模式
      /&lt;|&gt;|&amp;/,      // HTML 实体
      /\\\\[a-zA-Z]/          // 双反斜杠
    ];
    
    const hasIssues = issuePatterns.some(pattern => pattern.test(text));
    console.log('检测公式问题:', hasIssues, '文本:', text.substring(0, 100));
    return hasIssues;
  }

  /**
   * 自动修复页面中的所有公式
   * @param {Element} container - 容器元素，默认为 document.body
   */
  async autoFixPage(container = document.body) {
    const textNodes = this.getTextNodes(container);
    let totalFixed = 0;
    
    textNodes.forEach(node => {
      const originalText = node.textContent;
      
      if (this.hasFormulaIssues(originalText)) {
        const fixedText = this.fixFormulas(originalText);
        
        if (fixedText !== originalText) {
          // 创建新的元素来替换文本节点
          const wrapper = document.createElement('span');
          wrapper.innerHTML = fixedText;
          node.parentNode.replaceChild(wrapper, node);
          totalFixed++;
        }
      }
    });
    
    if (totalFixed > 0) {
      console.log(`页面修复完成，共处理 ${totalFixed} 个文本节点`);
      
      // 重新渲染 MathJax
      if (window.MathJax && window.MathJax.typesetPromise) {
        await window.MathJax.typesetPromise([container]);
        console.log('MathJax 重新渲染完成');
      }
    }
    
    return totalFixed;
  }

  /**
   * 获取元素中的所有文本节点
   * @param {Element} element - 要搜索的元素
   * @returns {Array} 文本节点数组
   */
  getTextNodes(element) {
    const textNodes = [];
    const walker = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          // 跳过脚本和样式标签
          const parent = node.parentElement;
          if (parent && ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName)) {
            return NodeFilter.FILTER_REJECT;
          }
          
          // 只处理包含可能公式的文本
          if (this.hasFormulaIssues(node.textContent)) {
            return NodeFilter.FILTER_ACCEPT;
          }
          
          return NodeFilter.FILTER_REJECT;
        }
      }
    );
    
    let node;
    while (node = walker.nextNode()) {
      textNodes.push(node);
    }
    
    return textNodes;
  }

  /**
   * 创建修复按钮
   * @param {Element} container - 按钮容器
   */
  createFixButton(container = document.body) {
    const button = document.createElement('button');
    button.innerHTML = '🔧 修复公式乱码';
    button.style.cssText = `
      position: fixed;
      top: 70px;
      right: 20px;
      z-index: 1000;
      padding: 10px 15px;
      background: linear-gradient(135deg, #ff9800, #f57c00);
      color: white;
      border: none;
      border-radius: 25px;
      cursor: pointer;
      font-weight: 500;
      box-shadow: 0 4px 15px rgba(0,0,0,0.2);
      transition: all 0.3s ease;
    `;
    
    button.addEventListener('mouseenter', () => {
      button.style.transform = 'translateY(-2px)';
      button.style.boxShadow = '0 6px 20px rgba(0,0,0,0.3)';
    });
    
    button.addEventListener('mouseleave', () => {
      button.style.transform = 'translateY(0)';
      button.style.boxShadow = '0 4px 15px rgba(0,0,0,0.2)';
    });
    
    button.addEventListener('click', async () => {
      button.innerHTML = '🔄 修复中...';
      button.disabled = true;
      
      try {
        const fixedCount = await this.autoFixPage();
        
        if (fixedCount > 0) {
          button.innerHTML = `✅ 已修复 ${fixedCount} 处`;
          setTimeout(() => {
            button.style.display = 'none';
          }, 3000);
        } else {
          button.innerHTML = '✅ 无需修复';
          setTimeout(() => {
            button.innerHTML = '🔧 修复公式乱码';
            button.disabled = false;
          }, 2000);
        }
      } catch (error) {
        console.error('修复失败:', error);
        button.innerHTML = '❌ 修复失败';
        setTimeout(() => {
          button.innerHTML = '🔧 修复公式乱码';
          button.disabled = false;
        }, 2000);
      }
    });
    
    container.appendChild(button);
    return button;
  }
}

// 创建全局实例
window.formulaFixer = new FormulaFixer();

// 自动检测和提示
document.addEventListener('DOMContentLoaded', () => {
  console.log('公式修复工具已加载');
  
  setTimeout(() => {
    const bodyText = document.body.textContent || document.body.innerText;
    
    if (window.formulaFixer.hasFormulaIssues(bodyText)) {
      console.log('检测到可能的公式乱码，建议使用修复工具');
      
      // 自动创建修复按钮
      window.formulaFixer.createFixButton();
    }
  }, 1000);
});

// 导出便捷函数
window.fixFormulas = (text) => window.formulaFixer.fixFormulas(text);
window.autoFixPage = () => window.formulaFixer.autoFixPage();

console.log('公式修复工具已加载');