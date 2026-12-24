# LocalLama

A chat app for models that run on your own computer. React in `frontend`, Node.js
and MongoDB in `backend`, [Ollama](https://ollama.com) for the models.

## Run it

You need Node.js and Ollama with at least one model.

```sh
npm install
npm start
```

Then open http://localhost:5173. This builds the app, then starts the database and
one server for the app and its API. The first start downloads MongoDB (about
900 MB), so give it a few minutes.

Chats are saved in `backend/data`.

To work on the code, use `npm run dev` instead. It has the same address and shows
changes as you save them. Run only one of the two at a time.

## Chats

Every chat has its own address, such as `/chats/zUBK6NRuk2okAZom4AHaH8`. The code
is random, so it says nothing about other chats. You can bookmark it, reload it,
and use back and forward.

If you reload while a reply is being written, the model carries on and the reply
shows up when it is finished.

The **⋯** button on a chat in the sidebar renames, pins or deletes it. Pinned chats
stay in a group at the top. Deleting a chat also deletes its messages, and stops a
reply that is still being written.

While a reply is being written, the send button turns into a stop button. What was
written so far stays in the chat.

## Models

**Models** in the sidebar downloads, loads, unloads and deletes models. When the
backend starts, it runs `ollama list`. After you add or remove a model outside the
app, restart it.

The chosen model loads when you type the first letter of a message, so it is ready
sooner. It then stays in memory, also after you close the app, until you press
**Unload** or quit Ollama. Ollama can still drop an idle model to make room for
another one.

The gauge at the top right shows what the computer is doing. Every number is
measured by the backend or by Ollama. What isn't known isn't shown.

## Settings

**General** holds your name and location for the greeting. Both are saved only in
this browser. **Clear all chats** deletes every chat and keeps both.

**Use current location** asks the browser where you are, then sends that point,
rounded to about 1 km, to [BigDataCloud](https://www.bigdatacloud.com) to get
the city name. It checks again each time you open the app. To keep everything on
this computer, type the location yourself.

**Appearance** sets the theme and how lively the background is. **Visual effects**
is on by default. Turning it off makes the panels solid, which is easier on a slow
computer.

## Use another database

Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI`, for example
to a MongoDB Atlas address.

## The design

Colours, glass, corners and springs for both themes are in
`frontend/src/styles/tokens.css`. `Glass.jsx` is the material every panel is made
of, and `light.js` moves its highlight with the pointer. Search, Models and Settings are
made of its clearest kind, whose edge bends what lies behind it (`lens.js`). That
bending needs a Chromium browser such as Chrome or Edge; others show frosted glass.
`Sheet.jsx` grows a chat
out of the row you press.

**Ctrl K** (or ⌘K) opens the command palette, which searches your chats and runs
actions. On small screens, a tab bar replaces the sidebar.

`frontend/src/environment` draws the moving background with WebGL, without a
library. It is worked out on the graphics chip, so it takes little from the
processor. It stops when the page is hidden, lowers its own quality on a slow
computer, and stands still if the system asks for reduced motion. Without WebGL, a
still gradient shows instead.

## API

| Request | What it does |
| --- | --- |
| `GET /api/chats` | Lists recent chats, newest first, without messages |
| `GET /api/chats/:id` | Returns one chat with its messages, and whether a reply is being written |
| `POST /api/chats` | Starts a chat from `{ modelId, text }` |
| `POST /api/chats/:id/queries` | Adds a question from `{ text }` |
| `POST /api/chats/:id/queries/:queryId/response` | Streams the model's reply and saves it. `{ regenerate: true }` replaces the latest reply |
| `POST /api/chats/:id/queries/:queryId/stop` | Stops the reply and saves what was written so far |
| `PATCH /api/chats/:id` | Changes any of `{ modelId, title, pinned }` |
| `DELETE /api/chats/:id` | Deletes one chat and its messages |
| `DELETE /api/chats` | Deletes every chat and its messages |
| `GET /api/models` | Lists the installed models |
| `POST /api/models/load`, `/unload` | Moves `{ modelId }` in or out of memory |
| `POST /api/models/pull` | Downloads `{ modelId }` and streams the progress |
| `DELETE /api/models` | Deletes `{ modelId }` from this computer |
| `GET /api/system` | Processor, memory and loaded models right now |

There are no accounts, so the server only accepts connections from this computer, and
only at its own address. `HOST` and `ALLOWED_HOSTS` in `backend/.env` can open it to a
network you trust. Don’t put it on the internet: anyone could read your chats.

## Replies and context

The backend sends each question to Ollama and streams the answer back. Only text
is supported.

To keep local models fast, the model works with 4096 tokens at a time, and 1024
of those are kept for its reply. When a chat grows past that, the oldest turns
are left out of what the model sees. So are turns that repeat an earlier reply word
for word, because small models then get stuck on it. They stay saved and visible. Change both
limits in `backend/.env`. Smaller values answer sooner on a computer without a
graphics card.

## Data

Mongoose stores three collections in the `localbot` database:

- `chats`: address code, title, chosen model, whether it is pinned, and last activity
- `queries`: what you asked
- `responses`: what the model answered, linked to its query, with its speed
