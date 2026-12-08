# jev

A Claude Code mod that picks the model, the reasoning effort and the working method of every turn by the type of task you ask for. Plans and reviews go to the model that thinks best, code and bugs to the one that builds best, and the effort climbs with difficulty. It aims for the best result, not the cheapest one.

[Español más abajo](#en-español).

## Install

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

Requirements: a Claude Code build that runs mods (function hooks); it was tested on 2.1.339. If your account has no access to Fable, set the thinking model to `opus`.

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
3. shows the decision in the status line, for example `jev · plan/hard → fable · max`.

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

`max` is kept for hard plans and hard bugs, where a wrong first step costs the most. Models are named by alias (`fable`, `opus`, `sonnet`, `haiku`), so Claude Code resolves them for whatever provider your session uses.

General subagents that nobody picked a model for go through the same table: Sonnet to explore, the thinking model to plan or review, the building model for the rest. Subagents that bring their own model are left alone.

## By hand

- A tag at the start of the request wins over the classifier: `[chat]`, `[explore]`, `[plan]`, `[impl]`, `[bug]`, `[review]`, `[ui]`, `[writing]` (Spanish names work too: `[charla]`, `[explorar]`, `[texto]`). Add `!` to mark it hard: `[bug!] payments are charged twice`.
- `/jev <request>` shows what jev would pick, without running a turn. `/jev` alone shows the table and the last decision.

## Subagents

The plugin brings two read-only subagents that the method notes point to:

- `jev:explorador` (Sonnet, low effort): wide searches that only need a conclusion with `file:line` paths.
- `jev:revisor` (the thinking model, high effort): a clean-context review of a plan, a design or a diff, where every finding comes with a way to reproduce it.

Both read `~/.agents/AGENTS.md` or the repository's `AGENTS.md` first, if there is one.

## What it costs

- Switching models invalidates the prompt cache, so the first step of a turn that changes model takes longer.
- `max` can take several minutes on a large plan.
- If the classifier fails or names no type, the turn is left exactly as the session built it.
- Claude Code writes the system prompt with the session's model, so in a turn routed to another model the system prompt still names the session's. The `[jev]` note tells the model which one it really is.

## Development

```bash
claude plugin test .       # 27 tests: the routing table, the options and the hooks
claude plugin validate .   # manifest, marketplace and hooks module
eval/run.sh                # 46 real requests (30 in Spanish, 16 in English) against the real Haiku; minimum 80 %
```

To type-check, copy the engine's types into `.claude-plugin/types/` (Claude Code writes them there when it loads the mod from a folder you own) and run `npx -p typescript tsc -p .`.

Last eval, 8 Dec 2026: 46 of 46.

## Credits and license

jev started from `jev-model-router` in [davila7/claude-code-templates](https://github.com/davila7/claude-code-templates) (MIT, commit `24d9d16`). From it come the slot that ties a decision to the turn that reads it, the bare-command check and applying one decision to every step of a turn. That mod routes by difficulty to save cost and calls a paid third-party API; jev routes by task type for the best result, classifies only through the session's own client and adds the method note.

MIT. See [LICENSE](LICENSE).

---

## En español

jev es un mod de Claude Code que elige, en cada turno, el modelo, el esfuerzo y el método según el tipo de tarea. Planes y revisiones van al modelo que mejor piensa; código, bugs, UI y texto, al que mejor construye; el esfuerzo sube con la dificultad. Apunta al mejor resultado, no a gastar menos.

### Instalación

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

### Qué cuesta

Cambiar de modelo invalida la caché del prompt; `max` puede tardar varios minutos en un plan grande; si el clasificador falla, el turno queda tal como lo armó la sesión.
