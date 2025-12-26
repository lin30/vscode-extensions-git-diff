import * as vscode from 'vscode';
import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

export function activate(context: vscode.ExtensionContext) {
    console.log('Git Diff Explorer extension is activating...');

    let disposable = vscode.commands.registerCommand('gitDiffExplorer.open', () => {
        console.log('Git Diff Explorer command triggered');
        const panel = vscode.window.createWebviewPanel(
            'gitDiffExplorer',
            'Git Diff Explorer',
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                // VS Code 1.83.1 兼容的 localResourceRoots 配置
                localResourceRoots: [
                    vscode.Uri.file(path.join(context.extensionPath, 'out')),
                    vscode.Uri.file(path.join(context.extensionPath, 'dist'))
                ]
            }
        );

        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            vscode.window.showErrorMessage('请先打开一个 Git 仓库工作区');
            return;
        }
        const rootPath = workspaceFolder.uri.fsPath;

        // 确保 out 目录存在
        const outDir = path.join(context.extensionPath, 'out');
        if (!fs.existsSync(outDir)) {
            fs.mkdirSync(outDir, { recursive: true });
        }

        panel.webview.onDidReceiveMessage(async (message) => {
            try {
                switch (message.command) {
                    case 'ready':
                        const branchesRaw = execSync('git branch --format="%(refname:short)"', { cwd: rootPath }).toString();
                        const branches = branchesRaw.split('\n')
                            .filter(b => b.trim())
                            .map(name => ({ name }));
                        panel.webview.postMessage({ type: 'setBranches', data: branches });
                        break;

                    case 'requestDiff':
                        const { baseBranch, compareBranch } = message;
                        // 获取变更文件列表和状态
                        const diffSummary = execSync(`git diff --name-status ${baseBranch}..${compareBranch}`, { cwd: rootPath }).toString();

                        const files = diffSummary.split('\n').filter(Boolean).map(line => {
                            const parts = line.split(/\s+/);
                            const statusChar = parts[0];
                            const filePath = parts[1];
                            const status = statusChar.startsWith('A') ? 'added' : statusChar.startsWith('D') ? 'deleted' : 'modified';

                            let diffLines: any[] = [];
                            try {
                                // 获取具体改动行用于 UI 预览
                                const rawDiff = execSync(`git diff ${baseBranch}..${compareBranch} -- "${filePath}"`, { cwd: rootPath }).toString();
                                diffLines = rawDiff.split('\n').slice(4).map(l => ({
                                    type: l.startsWith('+') ? 'added' : l.startsWith('-') ? 'deleted' : 'neutral',
                                    content: l
                                }));
                            } catch (e) {}

                            return { path: filePath, status, diff: diffLines };
                        });

                        panel.webview.postMessage({
                            type: 'setDiff',
                            data: { baseBranch, compareBranch, files }
                        });
                        break;

                    case 'openDiffView':
                        // 使用 VS Code 原生 Diff 视图
                        const baseFile = path.join(context.extensionPath, 'out', `base_${path.basename(message.path)}`);
                        const compareFile = path.join(context.extensionPath, 'out', `compare_${path.basename(message.path)}`);

                        try {
                          // 将两个分支的文件内容提取到临时文件
                          fs.writeFileSync(baseFile, execSync(`git show ${message.baseBranch}:"${message.path}"`, { cwd: rootPath }));
                          fs.writeFileSync(compareFile, execSync(`git show ${message.compareBranch}:"${message.path}"`, { cwd: rootPath }));

                          await vscode.commands.executeCommand(
                              'vscode.diff',
                              vscode.Uri.file(baseFile),
                              vscode.Uri.file(compareFile),
                              `${path.basename(message.path)} (${message.baseBranch} ↔ ${message.compareBranch})`
                          );
                        } catch (err) {
                          // 回退：如果某侧文件不存在，直接打开当前文件
                          await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(path.join(rootPath, message.path)));
                        }
                        break;
                }
            } catch (err: any) {
                vscode.window.showErrorMessage(`Git 错误: ${err.message}`);
            }
        });

        panel.webview.html = getWebviewContent(panel.webview, context.extensionUri);
    });
    context.subscriptions.push(disposable);
    
    console.log('Git Diff Explorer extension activated successfully');
}

export function deactivate() {
    console.log('Git Diff Explorer extension deactivated');
}

function getWebviewContent(webview: vscode.Webview, extensionUri: vscode.Uri) {
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'out', 'webview.js'));
    console.log('Script URI:', scriptUri.toString());

    return `<!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Git Diff Explorer</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <style>
            body { margin: 0; padding: 0; background-color: #0d1117; color: #c9d1d9; }
            #root { height: 100vh; }
        </style>
    </head>
    <body>
        <div id="root"></div>
        <script type="module" src="${scriptUri}"></script>
    </body>
    </html>`;
}