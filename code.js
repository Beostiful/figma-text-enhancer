// Figma Plugin – Text Enhancer AI
// code.js runs in the Figma sandbox (no network access — API calls happen in ui.html)
// Uses async node access required by "documentAccess": "dynamic-page"

figma.showUI(__html__, { width: 420, height: 680, title: 'Text Enhancer AI' });

// ── Persistent storage via figma.clientStorage ──

const STORAGE_KEYS = [
  'te-provider',
  'te-key-claude', 'te-key-openai', 'te-key-gemini',
  'te-model-claude', 'te-model-openai', 'te-model-gemini',
  'te-default-tone', 'te-default-scope',
];

async function loadAllSettings() {
  const settings = {};
  for (const key of STORAGE_KEYS) {
    const val = await figma.clientStorage.getAsync(key);
    if (val !== undefined && val !== null) {
      settings[key] = val;
    }
  }
  figma.ui.postMessage({ type: 'load-settings', settings });
}

loadAllSettings();

// ── Scan text nodes in selection ──

async function collectTextNodes(node) {
  const results = [];
  try {
    if (node.type === 'TEXT' && node.characters && node.characters.trim()) {
      results.push({
        id: node.id,
        text: node.characters,
        name: node.name,
      });
    }
  } catch (_) {
    // Skip nodes that can't be read
  }
  if ('children' in node) {
    for (const child of node.children) {
      const childResults = await collectTextNodes(child);
      results.push(...childResults);
    }
  }
  return results;
}

async function scanSelection() {
  const selection = figma.currentPage.selection;
  if (!selection.length) {
    figma.ui.postMessage({ type: 'scan-error', message: 'Select a frame first.' });
    return;
  }

  const allTextNodes = [];
  for (const node of selection) {
    const nodes = await collectTextNodes(node);
    allTextNodes.push(...nodes);
  }

  if (!allTextNodes.length) {
    figma.ui.postMessage({ type: 'scan-error', message: 'No text found in selection.' });
    return;
  }

  // Group by text content
  const groups = {};
  for (const tn of allTextNodes) {
    const key = tn.text;
    if (!groups[key]) {
      groups[key] = { text: key, nodes: [] };
    }
    groups[key].nodes.push({ id: tn.id, name: tn.name });
  }

  // Sort: most duplicates first, then alphabetically
  const sorted = Object.values(groups).sort((a, b) => {
    if (b.nodes.length !== a.nodes.length) return b.nodes.length - a.nodes.length;
    return a.text.localeCompare(b.text);
  });

  figma.ui.postMessage({
    type: 'scan-result',
    groups: sorted,
    totalNodes: allTextNodes.length,
    totalGroups: sorted.length,
  });
}

// ── Scan entire page for matching text ──

async function findAllMatchingText(originalText) {
  const results = [];
  async function walk(node) {
    if (node.type === 'TEXT' && node.characters === originalText) {
      results.push({ id: node.id, name: node.name });
    }
    if ('children' in node) {
      for (const child of node.children) {
        await walk(child);
      }
    }
  }
  await walk(figma.currentPage);
  return results;
}

// ── Replace text ──

async function replaceText(nodeIds, newText) {
  let updated = 0;
  for (const id of nodeIds) {
    const node = await figma.getNodeByIdAsync(id);
    if (!node || node.type !== 'TEXT') continue;

    // Load all fonts used in this text node
    const len = node.characters.length;
    const fontsToLoad = new Set();
    if (len === 0) {
      const font = node.fontName;
      if (font !== figma.mixed) {
        fontsToLoad.add(JSON.stringify(font));
      }
    } else {
      for (let i = 0; i < len; i++) {
        const font = node.getRangeFontName(i, i + 1);
        if (font !== figma.mixed) {
          fontsToLoad.add(JSON.stringify(font));
        }
      }
    }

    for (const fontStr of fontsToLoad) {
      await figma.loadFontAsync(JSON.parse(fontStr));
    }

    node.characters = newText;
    updated++;
  }
  return updated;
}

// ── Handle messages from UI ──

figma.ui.onmessage = async (msg) => {
  try {
    switch (msg.type) {
      case 'scan': {
        await scanSelection();
        break;
      }

      case 'find-all-matching': {
        const matches = await findAllMatchingText(msg.originalText);
        figma.ui.postMessage({
          type: 'all-matches',
          originalText: msg.originalText,
          matches,
        });
        break;
      }

      case 'replace': {
        const count = await replaceText(msg.nodeIds, msg.newText);
        figma.ui.postMessage({
          type: 'replace-done',
          count,
          originalText: msg.originalText,
          newText: msg.newText,
        });
        break;
      }

      case 'replace-all-in-page': {
        const allMatches = await findAllMatchingText(msg.originalText);
        const ids = allMatches.map(m => m.id);
        const count = await replaceText(ids, msg.newText);
        figma.ui.postMessage({
          type: 'replace-done',
          count,
          originalText: msg.originalText,
          newText: msg.newText,
        });
        break;
      }

      case 'highlight-node': {
        const node = await figma.getNodeByIdAsync(msg.nodeId);
        if (node) {
          figma.currentPage.selection = [node];
          figma.viewport.scrollAndZoomIntoView([node]);
        }
        break;
      }

      case 'save-setting': {
        await figma.clientStorage.setAsync(msg.key, msg.value);
        break;
      }

      case 'request-settings': {
        await loadAllSettings();
        break;
      }
    }
  } catch (err) {
    figma.ui.postMessage({ type: 'error', message: 'Error: ' + err.message });
  }
};
