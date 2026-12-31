<?php

namespace App\Controllers;

class NodeController extends BaseController {

    public function index(){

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