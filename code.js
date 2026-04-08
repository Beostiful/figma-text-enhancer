// Figma Plugin – Text Enhancer AI
// code.js runs in the Figma sandbox (no network access — API calls happen in ui.html)

figma.showUI(__html__, { width: 420, height: 680, title: 'Text Enhancer AI' });

// ── Persistent storage via figma.clientStorage ──
// localStorage is unreliable in Figma plugin iframes; clientStorage persists across reloads.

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

function collectTextNodes(node) {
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
      results.push(...collectTextNodes(child));
    }
  }
  return results;
}

function scanSelection() {
  const selection = figma.currentPage.selection;
  if (!selection.length) {
    figma.ui.postMessage({ type: 'scan-error', message: 'Select a frame first.' });
    return;
  }

  const allTextNodes = [];
  for (const node of selection) {
    allTextNodes.push(...collectTextNodes(node));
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
    groups[key].nodes.push({ id: tn.id, name: tn.name, fontSize: tn.fontSize });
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

function findAllMatchingText(originalText) {
  const results = [];
  function walk(node) {
    if (node.type === 'TEXT' && node.characters === originalText) {
      results.push({ id: node.id, name: node.name });
    }
    if ('children' in node) {
      for (const child of node.children) {
        walk(child);
      }
    }
  }
  walk(figma.currentPage);
  return results;
}

// ── Replace text ──

async function replaceText(nodeIds, newText) {
  let updated = 0;
  for (const id of nodeIds) {
    const node = figma.getNodeById(id);
    if (!node || node.type !== 'TEXT') continue;

    // Load all fonts used in this text node
    const len = node.characters.length;
    const fontsToLoad = new Set();
    if (len === 0) {
      // For empty text nodes, load the default font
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
        scanSelection();
        break;
      }

      case 'find-all-matching': {
        const matches = findAllMatchingText(msg.originalText);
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
        // Find ALL instances of originalText across the entire page
        const allMatches = findAllMatchingText(msg.originalText);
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
        const node = figma.getNodeById(msg.nodeId);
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
