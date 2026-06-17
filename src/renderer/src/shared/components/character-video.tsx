import { memo } from 'react'
import tressaFull from '@renderer/assets/TRESSA_FINAL.mp4'

function CharacterVideo(props: { ref: React.RefObject<HTMLVideoElement> }): React.JSX.Element {
  // const tressaFull = new URL('../../assets/TRESSA_FINAL.mp4', import.meta.url).href

  return (
    <video
      preload="auto"
      ref={props.ref}
      src={tressaFull}
      className="video-player"
      controls={false}
      autoPlay
      muted
      playsInline
      loop={false}
    />
  )
}

export default memo(CharacterVideo)
