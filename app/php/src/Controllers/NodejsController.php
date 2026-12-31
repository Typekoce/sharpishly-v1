<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\NodejsModel;

final class NodejsController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new NodejsModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new NodejsModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new NodejsModel())->remove((int) ($in['id'] ?? 0)));
    }

    /**
     * Scaffold a Node.js MVC application generator in TypeScript.
     */
    public function app(): void
    {
        $this->run('GET', fn() => [
            'filename' => 'generate-mvc.ts',
            'file'     => self::generatorSource(),
        ]);
    }

    private static function generatorSource(): string
    {
        return <<<'TS'
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface ScaffoldOptions {
  outDir: string;
  resource?: string; // URL path, e.g. "items" -> /items
  port?: number;
}

export function generateMvcApp({ outDir, resource = 'items', port = 3000 }: ScaffoldOptions): string[] {
  // The resource is embedded in generated code, so keep it to safe characters.
  if (!/^[a-z][a-z0-9-]*$/.test(resource)) {
    throw new Error('resource must be lowercase letters, digits or dashes');
  }

  // Generated code avoids backticks and ${} so these templates stay simple.
  const files: Record<string, string> = {
    'package.json': JSON.stringify(
      { name: 'mvc-app', private: true, type: 'module', scripts: { start: 'node src/server.ts' } },
      null,
      2,
    ) + '\n',

    // Model: data and rules only.
    'src/models/itemModel.ts': `export interface Item {
  id: number;
  name: string;
}

const items: Item[] = [{ id: 1, name: 'First ${resource}' }];

export const ItemModel = {
  all: (): Item[] => items,
  create: (name: string): Item => {
    const item = { id: items.length + 1, name };
    items.push(item);
    return item;
  },
};
`,

    // View: turns data into an HTTP response.
    'src/views/itemView.ts': `import type { ServerResponse } from 'node:http';
import type { Item } from '../models/itemModel.ts';

export function renderJson(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

export function renderList(res: ServerResponse, items: Item[]): void {
  renderJson(res, 200, { items });
}
`,

    // Controller: reads the request, calls the model, picks the view.
    'src/controllers/itemController.ts': `import type { IncomingMessage, ServerResponse } from 'node:http';
import { ItemModel } from '../models/itemModel.ts';
import { renderJson, renderList } from '../views/itemView.ts';

export const ItemController = {
  index(_req: IncomingMessage, res: ServerResponse): void {
    renderList(res, ItemModel.all());
  },
  store(req: IncomingMessage, res: ServerResponse): void {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        const parsed = body ? JSON.parse(body) : {};
        renderJson(res, 201, ItemModel.create(String(parsed.name ?? 'Untitled')));
      } catch {
        renderJson(res, 400, { error: 'Invalid JSON' });
      }
    });
  },
};
`,

    // Router and server entry point.
    'src/server.ts': `import { createServer } from 'node:http';
import { ItemController } from './controllers/itemController.ts';

const PORT = Number(process.env.PORT || ${port});

createServer((req, res) => {
  if (req.url === '/${resource}' && req.method === 'GET') return ItemController.index(req, res);
  if (req.url === '/${resource}' && req.method === 'POST') return ItemController.store(req, res);
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
}).listen(PORT, () => console.log('MVC app listening on http://localhost:' + PORT + '/${resource}'));
`,
  };

  const written: string[] = [];
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = join(outDir, relPath);
    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
    written.push(relPath);
  }
  return written;
}

// CLI: npx tsx generate-mvc.ts ./my-app [resource] [port]
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , target = './generated-mvc', resource, port] = process.argv;
  const created = generateMvcApp({ outDir: target, resource, port: port ? Number(port) : undefined });
  console.log('Generated:', created.join(', '));
}
TS;
    }
}