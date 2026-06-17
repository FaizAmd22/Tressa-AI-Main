/* eslint-disable react-hooks/set-state-in-effect */
import React, { useEffect, useState, CSSProperties } from 'react'

interface TypeWritterProps {
  text: string
  speed?: number
  textSize?: number
  top?: number | string
  isBold?: boolean
  color?: string
  onDone?: () => void
}

const TypeWritter: React.FC<TypeWritterProps> = ({
  text,
  speed = 60,
  textSize = 22,
  isBold = false,
  color = '#ffffff',
  top = '75%',
  onDone
}) => {
  const [displayedText, setDisplayedText] = useState('')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    setDisplayedText('')
    setIndex(0)
  }, [text])

  useEffect(() => {
    if (index >= text.length) {
      onDone?.()
      return
    }

    const timeout = setTimeout(() => {
      setDisplayedText((prev) => prev + text[index])
      setIndex((prev) => prev + 1)
    }, speed)

    return () => clearTimeout(timeout)
  }, [index, text, speed, onDone])

  const textStyle: CSSProperties = {
    color,
    fontSize: `${textSize}px`,
    fontWeight: isBold ? 'bold' : 'normal',
    textShadow: '0px 2px 8px rgba(0,0,0,1)',
    margin: 0
  }

  return (
    <div className="container-style" style={{ top: top }}>
      <p style={textStyle}>{displayedText}</p>
    </div>
  )
}

export default TypeWritter
