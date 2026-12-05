import { useEffect } from 'react'
import { useRouter } from 'next/router'

// Applies a light, accessible reveal treatment to public pages without requiring
// every page to duplicate animation code.
export default function PageReveal() {
  const router = useRouter()

  useEffect(() => {
    const root = document.querySelector('.site-page-shell')
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    const targets = [...root.querySelectorAll('main > section, main > div > section, main > div > div > section, [data-reveal], .card-stagger > *, .vert-interface section, .vert-interface article, .vert-interface form')]
      .filter((element) => !element.closest('[data-no-reveal]'))

    targets.forEach((element, index) => {
      element.classList.add('content-reveal')
      const siblings = element.parentElement?.classList.contains('card-stagger')
        ? [...element.parentElement.children]
        : null
      const revealIndex = siblings ? siblings.indexOf(element) : index
      element.style.setProperty('--reveal-delay', `${Math.min(revealIndex * (siblings ? 85 : 55), siblings ? 340 : 220)}ms`)
    })

    // Certains navigateurs embarques Android ne declenchent pas toujours
    // IntersectionObserver apres une navigation interne. Le contenu doit
    // rester lisible meme si l'animation ne peut pas etre jouee.
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((target) => target.classList.add('is-visible'))
      return undefined
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) entry.target.classList.add('is-visible')
        else entry.target.classList.remove('is-visible')
      })
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' })

    targets.forEach((target) => observer.observe(target))
    const failSafeTimer = window.setTimeout(() => {
      targets.forEach((target) => target.classList.add('is-visible'))
    }, 1800)

    return () => {
      window.clearTimeout(failSafeTimer)
      observer.disconnect()
    }
  }, [router.pathname])

  return null
}
