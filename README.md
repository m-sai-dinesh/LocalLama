# LocalLama

A private chat app for AI models that run on your own computer. It uses
[Ollama](https://ollama.com) to run the models and saves your chats in a database on
your computer. There is no account to create.

- [What it can do](#what-it-can-do)
- [Set it up](#set-it-up)
- [How to use it](#how-to-use-it)
- [What leaves your computer](#what-leaves-your-computer)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [For developers](#for-developers)

## What it can do

- **Chat with local models.** Replies appear as they are written. You can stop one, or
  have the latest one written again.
- **Readable replies.** Headings, lists, tables and highlighted code, with a copy
  button on every message and code block.
- **Organised chats.** Chats are saved and grouped by day. Rename, pin, search or
  delete them.
- **Model management.** Download, load, unload and delete Ollama models in the app.
- **System monitor.** See processor and memory use, reply speed, and how much of the
  model's context a chat takes up.
- **Your look.** Light and dark themes, glass panels and an animated background that
  you can turn down or off.
- **Any screen size.** On small screens, a tab bar replaces the sidebar.

It handles text only: no images, files or web search.

## Set it up

### 1. Install what it needs

- [Node.js](https://nodejs.org) 22.13 or newer; a current LTS version is best
- [Ollama](https://ollama.com/download), running

You don't need to install MongoDB. The app downloads and starts its own copy.

### 2. Get a model

`llama3.2:1b` is small and a good first try:

```sh
ollama pull llama3.2:1b
```

You can also skip this and download a model in the app later.

### 3. Install and start the app

In the project folder:

```sh
npm install
npm start
```

`npm install` also installs the packages of `backend` and `frontend`. `npm start`
builds the app, then starts the database and the server.

**The first start downloads MongoDB, about 900 MB**, so give it a few minutes. Later
starts skip that.

### 4. Open it

Go to **http://localhost:5173** once the terminal says `LocalLama is ready` and
`Connected to MongoDB`.

To stop the app, press **Ctrl C** in the terminal. To use it again, run `npm start`.

## How to use it

### Your first chat

1. Choose a model with the button in the message box.
2. Type your message. The model starts loading at the first letter, so it is ready
   sooner.
3. Press **Enter** to send. **Shift Enter** starts a new line.

The first reply takes longest, because the model has to be loaded into memory.

### While you chat

| To do this | Do this |
| --- | --- |
| Stop a reply | Press the stop button, which replaces the send button. What was written so far is kept |
| Get another version of the latest reply | Press **Write again** under it. The old reply is replaced once the new one is finished |
| Copy a message or some code | Press its copy button |
| Switch models | Choose another one in the message box. The chat goes on with that model |
| Return to the newest message | Press the down arrow that appears when you scroll up |

You can reload or close the page while a reply is being written. The model carries on,
and the reply is there when you come back, as long as the app is still running in the
terminal.

### Manage your chats

Point at a chat in the sidebar and press **⋯**. On touch screens the button is always
visible.

- **Rename**: type a new name and press **Enter**. **Escape** cancels.
- **Pin**: keeps the chat in a group at the top. **Unpin** puts it back.
- **Delete**: asks first, then removes the chat and its messages for good.

Every chat has its own address, so you can bookmark it or open it in another tab.

### Search and shortcuts

Press **Ctrl K** (**⌘K** on a Mac) or **Search** in the sidebar. It finds chats by
their title, not by what was said in them. It also runs actions, such as starting a
chat, switching models or changing the theme. Use the arrow keys and **Enter** to
choose, and **Escape** to close.

### Manage models

Open **Models** in the sidebar.

- **Download**: enter a name from the [Ollama library](https://ollama.com/library),
  such as `llama3.2:1b`. If you stop a download, starting it again carries on from
  there.
- **Load** and **Unload**: move a model into or out of memory. A model stays in memory,
  even after you close the app, until you unload it or quit Ollama. Ollama can also
  drop an idle model to make room for another. Unload it to free memory.
- **Delete**: removes the model from your computer.

If you add or remove models outside the app, for example with `ollama pull`, restart
the app to see the change.

### See what your computer is doing

The gauge at the top right opens the system monitor. It shows where the model runs
(CPU or GPU), the memory it uses, the speed of the last reply, the context used by the
chat, and graphs of processor and memory use.

### Settings

- **General**: your name and location, for the greeting. **Clear all chats** deletes
  every chat but keeps both.
- **Appearance**: the theme (light, dark or the same as your system), and the strength
  and speed of the background. If the app feels slow, turn off **Visual effects**.

## What leaves your computer

With local models, your chats stay on your computer. There are three exceptions:

- **Cloud models.** Ollama models whose name ends in `cloud` run on Ollama's servers,
  so those chats are sent there. The app says so when you choose one.
- **Use current location.** This sends your position, rounded to about 1 km, to
  [BigDataCloud](https://www.bigdatacloud.com) to get the city name, each time you open
  the app. Type your location instead to avoid that.
- **A database elsewhere.** If you set `MONGODB_URI` to a server, chats are saved there.

Your name, location and appearance settings are saved only in your browser.

## Configuration

Everything works without this. To change something, copy `backend/.env.example` to
`backend/.env`, edit it, and restart the app.

| Setting | Default | What it does |
| --- | --- | --- |
| `MONGODB_URI` | the app's own database | Uses another MongoDB, such as MongoDB Atlas |
| `CONTEXT_TOKENS` | `4096` | How much the model can take in at once, including its reply |
| `RESPONSE_TOKENS` | `1024` | The part of that kept free for the reply, which is also its longest length |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama answers |
| `PORT` | `5173`, or `4000` for the API in development | The port of the server |
| `HOST` | `127.0.0.1` | Which connections are accepted. By default, only from this computer |
| `ALLOWED_HOSTS` | none | Other names or addresses the app may be opened at, separated by commas |

**Longer memory or faster replies.** When a chat outgrows `CONTEXT_TOKENS`, the model
no longer sees its oldest messages. They stay saved and visible. Raise the number for a
longer memory; lower it if replies are slow or memory runs out.

**Use it from another device.** Set `HOST=0.0.0.0`, and `ALLOWED_HOSTS` to this
computer's address, such as `192.168.1.20`. Then run `npm start` and open
`http://192.168.1.20:5173` on the other device. Only do this on a network you trust,
and never on the internet: there are no accounts, so anyone who can open the app can
read and delete every chat.

### Where chats are saved

The app's own database keeps its files in `backend/data`. To back up your chats, stop
the app and copy that folder. If MongoDB is already running on port 27017, the app uses
that one instead, and the chats are saved there.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| “Can't reach Ollama” or “Ollama isn't running” | Start Ollama, then try again |
| “Ollama isn't installed, or isn't on your PATH” | Install Ollama, open a new terminal and restart the app |
| No models to choose from | Download one under **Models** |
| A model is missing from the list | Restart the app. It reads the list when it starts |
| “The database isn't ready yet” | Wait. On the first start, MongoDB may still be downloading |
| “Could not start on port 5173” | Stop the other program on that port, such as a second copy of this app, or set `PORT` |
| “This address isn't allowed” | Add the address to `ALLOWED_HOSTS` |
| Replies are very slow | Use a smaller model, lower `CONTEXT_TOKENS`, or turn off **Visual effects** |
| “This reply reached the length limit” | Ask the model to continue, or raise `RESPONSE_TOKENS` together with `CONTEXT_TOKENS` |

## For developers

The frontend is React with Vite. The backend is Node.js with Express and Mongoose.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app at the same address and shows changes as you save them. The API is on port 4000 |
| `npm start` | Builds the app and runs it with one server |
| `npm run build` | Only builds the app, into `frontend/dist` |
| `npm test` | Tests the backend with a temporary database and a pretend Ollama, so your chats are safe |
| `npm run lint --prefix frontend` | Checks the frontend code |

Run only one of `npm run dev` and `npm start` at a time.

### Where things are

```
backend/
  scripts/db.js        starts the local MongoDB
  src/server.js        starts the server
  src/app.js           puts the API together
  src/chats.js         chats, messages and replies
  src/models.js        loading, downloading and deleting models
  src/ollama.js        talks to Ollama
  src/context.js       chooses what the model gets to see of a chat
  src/schemas.js       what is saved in the database
  src/security.js      allowed addresses and security headers
  src/system.js        readings for the system monitor
  test/                tests
frontend/src/
  App.jsx              the state of the app, and what holds it together
  api.js               calls to the backend
  components/          the parts of the interface
  environment/         the animated background, drawn with WebGL
  styles/tokens.css    colours, corners, type and motion for both themes
  lens.js, light.js    the bending edge and the moving highlight of the glass
```

The bending edge of the glass needs a Chromium browser, such as Chrome or Edge. Other
browsers show frosted glass. Animations are reduced if the system asks for that.

### How a reply is made

1. The question is saved first, so it isn't lost if the model fails.
2. `context.js` picks the messages that fit. It leaves out the oldest ones when space
   runs out, and turns whose reply repeats an earlier one, because small models get
   stuck on repetition.
3. Ollama's answer is streamed to the page, and saved when it is finished or stopped.

### API

| Request | What it does |
| --- | --- |
| `GET /api/chats` | Lists the chats, last used first, without messages |
| `POST /api/chats` | Starts a chat from `{ modelId, text }` |
| `GET /api/chats/:id` | Returns one chat with its messages, and whether a reply is being written |
| `PATCH /api/chats/:id` | Changes any of `{ modelId, title, pinned }` |
| `DELETE /api/chats/:id` | Deletes one chat and its messages |
| `DELETE /api/chats` | Deletes every chat and its messages |
| `POST /api/chats/:id/queries` | Adds a question from `{ text }` |
| `POST /api/chats/:id/queries/:queryId/response` | Streams the model's reply and saves it. `{ regenerate: true }` replaces the latest reply |
| `POST /api/chats/:id/queries/:queryId/stop` | Stops the reply and saves what was written so far |
| `GET /api/models` | Lists the installed models |
| `POST /api/models/load` | Loads `{ modelId }` into memory |
| `POST /api/models/unload` | Removes `{ modelId }` from memory |
| `POST /api/models/pull` | Downloads `{ modelId }` and streams the progress |
| `DELETE /api/models` | Deletes `{ modelId }` from this computer |
| `GET /api/system` | Processor, memory and loaded models right now |

Streams send one JSON object per line.

### Database

The `localbot` database has three collections:

- `chats`: address code, title, chosen model, whether it is pinned, and last activity
- `queries`: what you asked
- `responses`: what the model answered, linked to its question, with the reply speed
