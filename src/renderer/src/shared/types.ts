export type CharacterStyle =
  | 'fixingHair'
  | 'suprised'
  | 'fixingGlasses'
  | 'sleepy'
  | 'idle'
  | 'idle2'
  | 'checkingWatch'
  | 'talking'
  | 'talking2'

export type CharacterLevel = 'short' | 'medium' | 'long'

export type CharacterState = {
  [key in CharacterStyle]: {
    time: {
      start: number
      end: number
    }
  }
}

export type IdleCharacterStyle =
  | 'fixingHair'
  | 'suprised'
  | 'fixingGlasses'
  | 'sleepy'
  | 'idle'
  | 'idle2'
  | 'checkingWatch'

export type IdleCharacterState = {
  [key in IdleCharacterStyle]: {
    time: {
      start: number
      end: number
    }
  }
}
