export type AdminUser = {
  id: string
  name: string
  email: string | null
  status: string
  projectCount: number
  joinedAt: string
  initials: string
  color: 'blue' | 'purple' | 'orange' | 'green'
}

export type AdminProject = {
  id: string
  name: string
  course: string
  leader: string
  memberCount: number
  progress: number
  deadline: string | null
  status: string
}

