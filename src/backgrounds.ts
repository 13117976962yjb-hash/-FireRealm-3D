export type RealSceneBackground = {
  id: string
  name: string
  location: string
  photographer: string
  profileUrl: string
  photoUrl: string
  sourceUrl: string
  license: 'Unsplash License'
  kind: 'real-photo'
}

/** Verified real-camera night scenes. Keep source and photographer credits with every asset. */
export const REAL_SCENE_BACKGROUNDS: RealSceneBackground[] = [
  {
    id: 'boston-night-city',
    name: '波士顿夜色',
    location: '美国·波士顿',
    photographer: 'Artem Sapegin',
    profileUrl: 'https://unsplash.com/@sapegin',
    photoUrl: 'https://images.unsplash.com/photo-1540888513280-fac1aa56c69f?auto=format&fit=crop&fm=jpg&q=85&w=2400',
    sourceUrl: 'https://unsplash.com/photos/landscape-photography-of-city-during-nightime-PoHAyYLpkOM',
    license: 'Unsplash License',
    kind: 'real-photo',
  },
  {
    id: 'tokyo-roppongi-night',
    name: '东京六本木夜景',
    location: '日本·东京',
    photographer: 'Mingwei Lim',
    profileUrl: 'https://unsplash.com/@cmzw',
    photoUrl: 'https://images.unsplash.com/photo-1660292318896-0c684c801e3f?auto=format&fit=crop&fm=jpg&q=85&w=2400',
    sourceUrl: 'https://unsplash.com/photos/a-city-at-night-BpuF14DFbYs',
    license: 'Unsplash License',
    kind: 'real-photo',
  },
  {
    id: 'hong-kong-waterfront',
    name: '香港海滨夜景',
    location: '中国香港',
    photographer: 'Stian Skevik',
    profileUrl: 'https://unsplash.com/@stian_skevik',
    photoUrl: 'https://images.unsplash.com/photo-1725699901910-e52a7c49552e?auto=format&fit=crop&fm=jpg&q=85&w=2400',
    sourceUrl: 'https://unsplash.com/photos/a-view-of-a-city-at-night-from-the-water-drezZqap8QY',
    license: 'Unsplash License',
    kind: 'real-photo',
  },
  {
    id: 'starry-rocky-coast',
    name: '星夜海岸',
    location: '实景海岸摄影',
    photographer: 'Evgeni Tcherkasski',
    profileUrl: 'https://unsplash.com/@evgenit',
    photoUrl: 'https://images.unsplash.com/photo-1567674867291-b2595ac53ab4?auto=format&fit=crop&fm=jpg&q=85&w=2400',
    sourceUrl: 'https://unsplash.com/photos/rocky-seashore-during-starry-night-BfBhwJ4qafo',
    license: 'Unsplash License',
    kind: 'real-photo',
  },
]

export function getRealSceneBackground(id: string): RealSceneBackground | undefined {
  return REAL_SCENE_BACKGROUNDS.find(background => background.id === id)
}
