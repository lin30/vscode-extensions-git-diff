// Define types for VS Code webview API
declare function acquireVsCodeApi(): {
  postMessage: (message: any) => void;
  getState: () => any;
  setState: (newState: any) => void;
};

interface Branch {
  name: string;
}

interface FileDiff {
  path: string;
  status: 'added' | 'deleted' | 'modified';
  diff: any[];
}

interface DiffData {
  baseBranch: string;
  compareBranch: string;
  files: FileDiff[];
}

// Type definition for VS Code messages
type VSCodeMessage = {
  type: string;
  data: any;
};

// This is the webview TypeScript file that handles the UI logic for the Git Diff Explorer

// Wait for the page to load
document.addEventListener('DOMContentLoaded', () => {
  // Get the VS Code API
  const vscode = acquireVsCodeApi();

  // Send a message to the extension when the webview is ready
  vscode.postMessage({
    command: 'ready'
  });

  // Listen for messages from the extension
  window.addEventListener('message', (event: MessageEvent) => {
    const message: VSCodeMessage = event.data;

    switch (message.type) {
      case 'setBranches':
        renderBranches(message.data as Branch[]);
        break;
      case 'setDiff':
        renderDiff(message.data as DiffData);
        break;
    }
  });

  // Function to render the available branches
  function renderBranches(branches: Branch[]) {
    const root = document.getElementById('root') as HTMLElement;
    root.innerHTML = `
      <div class="container mx-auto p-4">
        <h1 class="text-2xl font-bold mb-6">Git Diff Explorer</h1>

        <div class="mb-6">
          <label class="block text-sm font-medium mb-2">Base Branch:</label>
          <select id="baseBranch" class="w-full p-2 border rounded bg-gray-700 text-white">
            ${branches.map(branch => `<option value="${branch.name}">${branch.name}</option>`).join('')}
          </select>
        </div>

        <div class="mb-6">
          <label class="block text-sm font-medium mb-2">Compare Branch:</label>
          <select id="compareBranch" class="w-full p-2 border rounded bg-gray-700 text-white">
            ${branches.map(branch => `<option value="${branch.name}">${branch.name}</option>`).join('')}
          </select>
        </div>

        <button id="compareBtn" class="bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded">
          Compare Branches
        </button>

        <div id="diffResults" class="mt-6"></div>
      </div>
    `;

    // Add event listener to the compare button
    const compareBtn = document.getElementById('compareBtn') as HTMLButtonElement;
    compareBtn.addEventListener('click', () => {
      const baseBranchSelect = document.getElementById('baseBranch') as HTMLSelectElement;
      const compareBranchSelect = document.getElementById('compareBranch') as HTMLSelectElement;

      const baseBranch = baseBranchSelect.value;
      const compareBranch = compareBranchSelect.value;

      if (baseBranch && compareBranch) {
        vscode.postMessage({
          command: 'requestDiff',
          baseBranch,
          compareBranch
        });
      }
    });
  }

  // Function to render the diff results
  function renderDiff(diffData: DiffData) {
    const diffResults = document.getElementById('diffResults') as HTMLElement;

    if (!diffData.files || diffData.files.length === 0) {
      diffResults.innerHTML = '<p class="text-gray-300">No differences found between branches.</p>';
      return;
    }

    let html = `
      <h2 class="text-xl font-semibold mb-4">Changes: ${diffData.baseBranch} → ${diffData.compareBranch}</h2>
      <div class="overflow-x-auto">
        <table class="min-w-full bg-gray-800 rounded">
          <thead>
            <tr class="border-b border-gray-700">
              <th class="py-2 px-4 text-left">File</th>
              <th class="py-2 px-4 text-left">Status</th>
              <th class="py-2 px-4 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
    `;

    diffData.files.forEach(file => {
      const statusText = file.status.charAt(0).toUpperCase() + file.status.slice(1);
      const statusClass = file.status === 'added' ? 'text-green-400' :
                         file.status === 'deleted' ? 'text-red-400' : 'text-yellow-400';

      html += `
        <tr class="border-b border-gray-700">
          <td class="py-2 px-4">${file.path}</td>
          <td class="py-2 px-4"><span class="${statusClass}">${statusText}</span></td>
          <td class="py-2 px-4">
            <button class="open-diff-btn bg-blue-600 hover:bg-blue-700 text-white py-1 px-3 rounded text-sm"
              data-base-branch="${diffData.baseBranch}"
              data-compare-branch="${diffData.compareBranch}"
              data-path="${file.path}">
              View Diff
            </button>
          </td>
        </tr>
      `;
    });

    html += `
          </tbody>
        </table>
      </div>
    `;

    diffResults.innerHTML = html;

    // Add event listeners to the "View Diff" buttons
    const buttons = document.querySelectorAll('.open-diff-btn') as NodeListOf<HTMLButtonElement>;
    buttons.forEach(button => {
      button.addEventListener('click', (e: Event) => {
        const target = e.target as HTMLElement;
        const path = target.dataset.path as string;
        const baseBranch = target.dataset.baseBranch as string;
        const compareBranch = target.dataset.compareBranch as string;

        vscode.postMessage({
          command: 'openDiffView',
          path,
          baseBranch,
          compareBranch
        });
      });
    });
  }
});