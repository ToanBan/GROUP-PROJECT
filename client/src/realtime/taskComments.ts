import { io, type Socket } from 'socket.io-client'
import type { TaskCommentApi } from '../api/projects'

type ServerToClientEvents = {
  'task:joined': (task: { projectId: string; taskId: string }) => void
  'task:join:error': (error: { code: string }) => void
  'task:comment:created': (comment: TaskCommentApi) => void
}

type ClientToServerEvents = {
  'task:join': (task: { projectId: string; taskId: string }) => void
}

export type TaskCommentsSocket = Socket<ServerToClientEvents, ClientToServerEvents>

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001'

export function connectTaskComments(accessToken: string): TaskCommentsSocket {
  return io(apiUrl.replace(/\/$/, ''), {
    auth: { token: accessToken },
  }) as TaskCommentsSocket
}
