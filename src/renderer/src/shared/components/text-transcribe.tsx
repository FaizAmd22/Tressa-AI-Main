import { useEffect, useState, useRef } from 'react'

interface TextTranscribeProps {
  text: string
  maxWords?: number
  autoSize?: boolean
  delay?: number
}

function TextTranscribe({
  text,
  maxWords = 8,
  autoSize = false,
  delay = 3000
}: TextTranscribeProps): React.JSX.Element {
  const [currentSubtitle, setCurrentSubtitle] = useState('')
  const [queue, setQueue] = useState<string[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [calculatedMaxWords, setCalculatedMaxWords] = useState(maxWords)
  const subtitleRef = useRef<HTMLDivElement>(null)

  // Calculate max words based on container width
  useEffect(() => {
    if (!autoSize || !subtitleRef.current) {
      setCalculatedMaxWords(maxWords)
      return
    }

    const calculateWordsPerLine = () => {
      const container = subtitleRef.current
      if (!container) return maxWords

      // Create a temporary span to measure average word width
      const span = document.createElement('span')
      span.style.visibility = 'hidden'
      span.style.position = 'absolute'
      span.style.whiteSpace = 'nowrap'
      span.textContent = 'average ' // Average word length
      
      // Copy computed styles from container
      const styles = window.getComputedStyle(container)
      span.style.fontSize = styles.fontSize
      span.style.fontFamily = styles.fontFamily
      span.style.fontWeight = styles.fontWeight
      
      document.body.appendChild(span)
      const avgWordWidth = span.offsetWidth
      document.body.removeChild(span)

      const containerWidth = container.offsetWidth
      const wordsPerLine = Math.floor(containerWidth / avgWordWidth)
      
      // Return words for 2 lines
      return Math.max(wordsPerLine * 2, 4) // Minimum 4 words
    }

    setCalculatedMaxWords(calculateWordsPerLine())

    // Recalculate on resize
    const handleResize = () => {
      setCalculatedMaxWords(calculateWordsPerLine())
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [autoSize, maxWords])

  // Split text into chunks of calculatedMaxWords
  useEffect(() => {
    if (!text) {
      setCurrentSubtitle('')
      setQueue([])
      setCurrentIndex(0)
      return
    }

    const words = text.trim().split(/\s+/)
    const chunks: string[] = []

    for (let i = 0; i < words.length; i += calculatedMaxWords) {
      chunks.push(words.slice(i, i + calculatedMaxWords).join(' '))
    }

    setQueue(chunks)
    setCurrentIndex(0)
  }, [text, calculatedMaxWords])

  // Display each chunk with configurable delay
  useEffect(() => {
    if (queue.length === 0) return

    setCurrentSubtitle(queue[currentIndex])

    if (currentIndex < queue.length - 1) {
      const timer = setTimeout(() => {
        setCurrentIndex((prev) => prev + 1)
      }, delay)

      return () => clearTimeout(timer)
    }

    return () => {}
  }, [queue, currentIndex, delay])

  return (
    <div ref={subtitleRef} className="video-subtitle">
      {currentSubtitle}
    </div>
  )
}

export default TextTranscribe
