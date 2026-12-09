# jev

A Claude Code mod that picks the model, the reasoning effort and the working method of every turn from the type of task you ask for. By default plans and reviews run on Fable, code, bugs, UI and writing run on Opus, and the effort climbs with the difficulty. It aims for the best result, not the cheapest one.

[Español más abajo](#en-español).

## What you see

You write as usual. Before each turn jev reads the request and shows its decision in the status line. These three are real outputs:

```
the login returns 500 in production since yesterday, find out why
  jev · debug/hard → opus · max

review the plan in docs/plan.md and look for gaps
  jev · review/medium → fable · high

thanks, that works
  jev · chat/easy → session · medium
```

## Install

### With your agent

Paste this into Claude Code, or into any coding agent on a machine that has Claude Code:

```
Install jev from https://github.com/galfredevs/jev
```

The agent checks your setup, asks you three things (language, which models your account has, where to install it) and leaves it running. The steps it follows are in [Installing jev for someone](#installing-jev-for-someone-notes-for-agents).

### By hand

At the prompt of a Claude Code terminal session:

```
/plugin install jev --marketplace galfredevs/jev
```

Answer `y` to add the marketplace, pick a scope (user is the first one) and set the options. jev is active in that session right away.

From a shell:

```bash
claude plugin install jev --marketplace galfredevs/jev
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `galfredevs/jev`, then Add plugin.

Requirements: Claude Code 2.1.275 or newer (tested on 2.1.339). If your account has no access to Fable, set the thinking model to `opus`.

## Installing jev for someone (notes for agents)

You are an agent and a person asked you to install jev. Follow these steps in order and talk to the person in their language. Step 2 is not optional: ask its three questions in one message and install nothing until the person answers, even when you could guess the answers from their settings. If you cannot ask in this conversation, end your reply with the three questions and stop.

What you are installing: a plugin for Claude Code. It runs inside the person's Claude Code sessions, classifies each prompt with one Haiku request through their own Claude session, and changes the model and the reasoning effort of that turn. It makes no network requests of its own and writes no files. All of its code is `hooks/jev.ts` and `hooks/policy.ts`, about 500 lines, if the person wants it read first.

1. Check the machine, changing nothing:
   - `claude --version` answers with 2.1.275 or newer. If Claude Code is missing or older, say so and stop: installing or updating it is the person's decision.
   - `claude auth status` reports `"loggedIn": true`. If not, ask the person to sign in themselves (`claude`, then `/login`) and wait. Never handle their credentials, and do not repeat the account details that command prints.
   - `claude plugin list` does not show `jev@jev`. If it does, tell the person which version they have and offer `claude plugin update jev@jev` instead of a second install.
   - Whether a fixed effort is configured: the `CLAUDE_CODE_EFFORT_LEVEL` environment variable, or `effortLevel` in `~/.claude/settings.json`. Claude Code gives that variable precedence over every other effort setting, so with it set the effort jev picks may not apply. Tell the person what you found and let them decide; do not edit their settings yourself. An effort fixed per model under `modelSettings` is not a problem: jev's choice wins over it (measured on the requests sent to the API).
2. Ask the person, all at once:
   - The language of jev's notes and status line: Spanish (`es`) or English (`en`).
   - Whether their account can use Fable, the model jev sends plans and reviews to. If they do not know, offer to find out with `claude -p --model fable "Reply with: ok"`, which makes one small request. If it fails, the thinking model is `opus`.
   - Where to install it: for all their projects (`user`, the usual choice) or only for the repository you are in (`project`, which adds jev to that repository's `.claude/settings.json`, so whoever works on it gets it too).
3. Install with their answers, in one command:

   ```bash
   claude plugin install jev --marketplace galfredevs/jev --scope user --config language=es --config thinking_model=fable --config building_model=opus
   ```

   Keep `building_model=opus` unless the person says their account has no Opus; then use `sonnet`.
4. Verify, and show the person the output of any step that fails instead of trying another way:
   - `claude plugin list` shows `jev@jev` enabled.
   - `claude -p "/jev"` prints the routing table. It makes no model request.
   - `claude -p "/jev add an endpoint to export customers as csv"` prints a line like `jev · implement/medium → opus · high`. It makes one Haiku request.
5. Tell the person, in a few lines:
   - jev is active in every Claude Code session they start from now on; in one that is already open, `/reload-plugins` loads it.
   - Each turn shows its decision in the status line, for example `jev · plan/hard → fable · max`.
   - A tag at the start of a request picks the task by hand (`[plan]`, `[bug!]`), and `/jev <request>` previews a decision without running a turn.
   - `/plugin configure jev@jev` changes the options and `claude plugin uninstall jev@jev` removes it.
   - If a plan or a review ever stops with a model error, their account cannot use the thinking model: set `thinking_model` to `opus`.

If you are not Claude Code (Codex, Cursor or another agent), jev does nothing for you, but the same steps install it for the person's Claude Code as long as the `claude` command exists on their machine.

## Options

| option | values | default | what it changes |
|---|---|---|---|
| `language` | `es`, `en` | `es` | language of the method notes, the status line and `/jev` |
| `thinking_model` | `fable`, `opus`, `sonnet` | `fable` | plans, reviews and the `jev:revisor` subagent |
| `building_model` | `opus`, `sonnet`, `fable` | `opus` | code, bugs, UI and writing |

Change them later with `/plugin configure jev@jev`, or from a shell:

```bash
echo '{"language":"en","thinking_model":"opus"}' | claude plugin configure jev@jev --values-stdin
```

## How it decides

Before each turn, Haiku reads your request and answers two words: the task type and the difficulty. The call takes about a second and goes through the session's own API client, so your prompt is not sent to anyone else. With that, jev:

1. switches the model and the effort for every step of the turn;
2. adds a short note with the method for that type of task (what to check before finishing, which skill to use if you have it);
3. shows the decision in the status line.

| task | model | effort (easy / medium / hard) |
|---|---|---|
| chat | the session's | medium / medium / high |
| explore | the session's (hands wide searches to `jev:explorador`) | medium / medium / high |
| plan | thinking (Fable) | high / xhigh / max |
| implement | building (Opus) | high / high / xhigh |
| debug | building (Opus) | high / xhigh / max |
| review | thinking (Fable) | high / high / xhigh |
| ui | building (Opus) | high / high / xhigh |
| writing | building (Opus) | medium / high / high |

Models are named by alias (`fable`, `opus`, `sonnet`, `haiku`), so Claude Code resolves them for whatever provider your session uses.

General subagents that nobody picked a model for go through the same table: Sonnet to explore, the thinking model to plan or review, the building model for the rest. Subagents that bring their own model are left alone.

## By hand

- A tag at the start of the request wins over the classifier: `[chat]`, `[explore]`, `[plan]`, `[impl]`, `[bug]`, `[review]`, `[ui]`, `[writing]` (Spanish names work too: `[charla]`, `[explorar]`, `[texto]`). Add `!` to mark it hard: `[bug!] payments are charged twice`.
- `/jev <request>` shows what jev would pick, without running a turn. `/jev` alone shows the table and the last decision.

## Subagents

The plugin brings two read-only subagents that the method notes point to:

- `jev:explorador` (Sonnet, low effort): wide searches that only need a conclusion with `file:line` paths.
- `jev:revisor` (the thinking model, high effort): a clean-context review of a plan, a design or a diff, where every finding comes with a way to reproduce it.

Both read `~/.agents/AGENTS.md` or the repository's `AGENTS.md` first, if there is one.

## Why it works this way

What is documented, and what is this mod's own choice:

- Anthropic describes its models by use. In the [models overview](https://platform.claude.com/docs/en/about-claude/models/overview), Opus 5.5 is the one for long-running agentic coding, Fable 5.2 the one for demanding reasoning, and Haiku 5.5 the one for classification and routing. jev's defaults follow that split: Fable for plans and reviews, Opus to build, Haiku to classify. Anthropic does not say that one model plans or codes better than another; that part is jev's default, and the options change it.
- Claude Code already switches model by phase in one case: the [`opusplan` alias](https://code.claude.com/docs/en/model-config.md) runs Opus in plan mode and Sonnet for execution. jev takes the same idea further: eight task types instead of two phases, read from what you write instead of a mode you toggle, with the effort included.
- Effort is a second dial, and the same page says when each level pays off: `high` where verification matters, `xhigh` for deeper reasoning at more token spend, and `max` for hard problems, with diminishing returns and a tendency to overthink. That is why jev keeps `max` for hard plans and hard bugs only, and never drops code below `high`.
- Classifying an input and sending it to a specialized path is the routing pattern in Anthropic's [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) (2024). jev applies it to the turn you are about to run.
- A fixed setup makes you choose one trade-off for the whole session: the strongest model at the highest effort is slow for a thank-you, and a light one falls short on a production bug. Routing per turn avoids the choice, and tags and options keep you in control when the classifier reads a request differently than you do.

What is measured: the classifier names the expected task type in 46 of 46 requests of `eval/cases.tsv` (30 in Spanish, 16 in English). What is not measured: whether the final result of a turn is better with jev than without it. That depends on your work, and there is no benchmark of it here.

## What it costs

- [Each model has its own prompt cache](https://code.claude.com/docs/en/prompt-caching.md), so the first step of a turn that changes model recomputes the whole request and takes longer. Changing only the effort keeps the cache on the current models when you use an API key or a subscription.
- One Haiku request per turn, about a second.
- `max` can take several minutes on a large plan.
- If the classifier fails or names no type, the turn is left exactly as the session built it.
- Claude Code writes the system prompt with the session's model, so in a turn routed to another model the system prompt still names the session's. The `[jev]` note tells the model which one it really is.

## Development

```bash
claude plugin test .       # 27 tests: the routing table, the options and the hooks
claude plugin validate .   # manifest, marketplace and hooks module
eval/run.sh                # 46 real requests against the real Haiku; minimum 80 %
```

To type-check, copy the engine's types into `.claude-plugin/types/` (Claude Code writes them there when it loads the mod from a folder you own) and run `npx -p typescript tsc -p .`.

Last eval, 8 Dec 2026: 46 of 46.

## Credits and license

jev started from `jev-model-router` in [davila7/claude-code-templates](https://github.com/davila7/claude-code-templates) (MIT, commit `24d9d16`). That mod classifies with Jev, TypeSafe's decision model, through TypeSafe's API or Vercel's AI Gateway when a key is set and through the engine's built-in classifier otherwise, and it routes by difficulty tier, effort and risk. From it come the slot that ties a decision to the turn that reads it, the bare-command check and applying one decision to every step of a turn.

The name comes from there too, but this mod does not use TypeSafe's Jev model. It was rewritten to route by task type, classify only with Haiku through the session's own client, and add the method note.

MIT. See [LICENSE](LICENSE).

---

## En español

jev es un mod de Claude Code que elige, en cada turno, el modelo, el esfuerzo y el método según el tipo de tarea. Por defecto, planes y revisiones corren en Fable; código, bugs, UI y texto, en Opus; y el esfuerzo sube con la dificultad. Apunta al mejor resultado, no a gastar menos.

### Instalación con tu agente

Pegale esto a Claude Code, o a cualquier agente en una compu que tenga Claude Code:

```
Instalá jev desde https://github.com/galfredevs/jev
```

El agente revisa tu instalación, te pregunta tres cosas (idioma, qué modelos tiene tu cuenta y dónde instalarlo) y lo deja andando. Los pasos que sigue están en [Installing jev for someone](#installing-jev-for-someone-notes-for-agents).

### Instalación a mano

En el prompt de una sesión de Claude Code en la terminal:

```
/plugin install jev --marketplace galfredevs/jev
```

Respondé `y` para sumar el marketplace, elegí el alcance (user es el primero) y las opciones. Desde una terminal: `claude plugin install jev --marketplace galfredevs/jev`. En la app de escritorio: + al lado del cuadro de texto, Plugins, Add marketplace con `galfredevs/jev` y Add plugin.

### Opciones

- `language`: `es` (por defecto) o `en`. Idioma de las notas, la línea de estado y `/jev`.
- `thinking_model`: `fable` (por defecto), `opus` o `sonnet`. Planes, revisiones y el subagente `jev:revisor`. Si tu cuenta no tiene Fable, poné `opus`.
- `building_model`: `opus` (por defecto), `sonnet` o `fable`. Código, bugs, UI y texto.

Se cambian con `/plugin configure jev@jev`, o desde una terminal con `echo '{"language":"en"}' | claude plugin configure jev@jev --values-stdin`.

### Cómo decide

Antes de cada turno, Haiku lee el pedido y devuelve el tipo de tarea y la dificultad, por el cliente de API de la propia sesión: el pedido no sale a terceros. jev cambia el modelo y el esfuerzo para todos los pasos del turno, le suma al modelo una nota con el método de ese tipo de tarea y lo muestra en la línea de estado, por ejemplo `jev · planear/difícil → fable · max`. La tabla es la de arriba.

### A mano

- Una etiqueta al principio le gana al clasificador: `[charla]`, `[explorar]`, `[plan]`, `[impl]`, `[bug]`, `[review]`, `[ui]`, `[texto]`. Con `!` lo marcás como difícil: `[bug!] el cobro se duplica`.
- `/jev <pedido>` muestra qué elegiría sin correr un turno; `/jev` solo muestra la tabla y la última decisión.

### Subagentes

`jev:explorador` (Sonnet) para búsquedas amplias y `jev:revisor` (el modelo de pensar) para revisar planes y diffs en contexto limpio. Los dos leen primero `~/.agents/AGENTS.md` o el `AGENTS.md` del repo, si existe.

### Por qué está armado así

- Anthropic describe sus modelos por uso: Opus para programar con agentes en tareas largas, Fable para razonamiento exigente y Haiku para clasificar y rutear. Los valores por defecto de jev siguen ese reparto. Anthropic no dice que un modelo planifique o programe mejor que otro: esa parte es una elección de jev, y se cambia con las opciones.
- Claude Code ya cambia de modelo por fase en un caso: el alias `opusplan` usa Opus en modo plan y Sonnet para ejecutar. jev lleva la misma idea a ocho tipos de tarea, leídos de lo que escribís, y suma el esfuerzo.
- `max` queda para planes y bugs difíciles porque la propia documentación avisa que rinde cada vez menos y tiende a pensar de más.
- Lo medido: el clasificador acierta el tipo en 46 de 46 pedidos del eval. Lo que no está medido: si el resultado final de un turno es mejor con jev que sin jev.

### Qué cuesta

Cada modelo tiene su propia caché de prompt, así que el primer paso de un turno que cambia de modelo tarda más. Suma un pedido a Haiku por turno, alrededor de un segundo. `max` puede tardar varios minutos en un plan grande. Si el clasificador falla, el turno queda tal como lo armó la sesión.
