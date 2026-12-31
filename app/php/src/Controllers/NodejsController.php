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
     * Scaffold a NodeJs MVC application
     */
    public function app(){

        $file = "export interface BatmanInput {
  
        }

        export const toolMeta = {
        name: 'batman',
        description: 'test',
        } as const;

        export async function run(input: BatmanInput): Promise<unknown> {
        return { ok: true, tool: 'batman', input };
        }";

        $this->json(['file' => $file]);
    }
}
