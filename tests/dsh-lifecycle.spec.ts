import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { createScope } from '@deepseek-ai/dsh-scope'
import { ToolsService } from '@deepseek-ai/dsh-tools'
import { PtcToolRegistry } from '@deepseek-ai/dsh-tool-registry-ptc'
import * as host from '../src/index.ts'

test('real PTC root follows live Agent scopes, preset selection and plugin unload', async t => {
  const ctx = new Context()
  ctx.provide('systemPrompt', { tools() {} })
  const tools = await ctx.plugin(ToolsService)
  t.after(() => tools.dispose())
  const root = new PtcToolRegistry(ctx, { name: 'run_code' })
  const reset = ctx.tools.setRoot(root)
  t.after(reset)
  const agent = { id: 'a', session: { header: { agentPreset: 'daily', cwd: process.cwd() } } }
  const scope = createScope(ctx, agent)
  t.after(() => scope.dispose())
  agent.ctx = scope.ctx
  ctx.provide('agents', { list: () => [agent], get: () => agent })
  ctx.provide('subagents', { registerProvider: () => () => {} })
  const plugin = await ctx.plugin(host, { presets: ['daily'] })
  const names = () => root.bindings(agent).map(t => t.name).sort()
  const expected = ['subagent_codex', 'subagent_codex_review']
  assert.deepEqual(names(), expected)
  assert.deepEqual(root.bindings(), [])
  ctx.emit('agent/created', { agent })
  ctx.emit('agent-preset/selected', agent.id, 'daily')
  assert.deepEqual(names(), expected)
  ctx.emit('agent-preset/selected', agent.id, 'other')
  assert.deepEqual(names(), [])
  ctx.emit('agent-preset/selected', agent.id, 'daily')
  assert.deepEqual(names(), expected)
  ctx.emit('agent/disposed', { agent })
  assert.deepEqual(names(), [])
  ctx.emit('agent/created', { agent })
  assert.deepEqual(names(), expected)
  await plugin.dispose()
  assert.deepEqual(names(), [])
})
