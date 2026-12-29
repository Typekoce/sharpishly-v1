// TODO: Deploy button is wired ({ deploy: true }) and tool_controller.js / TypescriptToolModel::deploy()
// are in place, but visibility/testing is parked due to unrelated plumbing:
// 1. Verify ./build.sh bundles tool-deploy-btn into public/script.js and bypass browser cache.
// 2. Unify storage paths (app/php/storage/ts-tools vs app/php/src/cmd/storage) and /work mount.
// 3. Fix App\Exceptions\ToolNotFoundException autoloading (500s on show).
const TypescriptController = createToolController('typescript', 'ts', { deploy: true });
