import { randomInt } from 'node:crypto'
import mongoose from 'mongoose'

const { Schema, model } = mongoose
const { ObjectId } = Schema.Types

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const CODE_LENGTH = 22

/** A random code for a chat's address, as hard to guess as a UUID. */
export const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('')

export const isCode = (value) => /^[A-Za-z0-9]{22}$/.test(value)

const chatSchema = new Schema({
  // What addresses and the API call this chat. MongoDB's own ids count upwards,
  // so they stay internal. Sparse, because chats from before codes have none yet.
  code: { type: String, default: newCode, index: { unique: true, sparse: true } },
  title: { type: String, required: true },
  modelId: { type: String, required: true },
  // Pinned chats stand above the others in the list.
  pinned: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  // Orders the recent chats. Changing the model doesn't count as activity.
  lastMessageAt: { type: Date, default: Date.now, index: true },
})

// What the person asked.
const querySchema = new Schema({
  chat: { type: ObjectId, ref: 'Chat', required: true, index: true },
  text: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
})

// What the model answered. Each query gets at most one response.
const responseSchema = new Schema({
  chat: { type: ObjectId, ref: 'Chat', required: true, index: true },
  query: { type: ObjectId, ref: 'Query', required: true, unique: true },
  modelId: { type: String, required: true },
  text: { type: String, required: true },
  // Measured by Ollama while it wrote the reply.
  stats: {
    type: { _id: false, promptTokens: Number, replyTokens: Number, tokensPerSecond: Number },
    default: undefined,
  },
  createdAt: { type: Date, default: Date.now },
})

export const Chat = model('Chat', chatSchema) // collection: chats
export const Query = model('Query', querySchema) // collection: queries
export const Response = model('Response', responseSchema) // collection: responses

/** Gives chats saved before codes existed one of their own. */
export async function addMissingCodes() {
  const chats = await Chat.find({ code: { $exists: false } }, { _id: 1 }).lean()
  await Promise.all(
    chats.map(({ _id }) =>
      Chat.updateOne({ _id, code: { $exists: false } }, { $set: { code: newCode() } }),
    ),
  )
}
