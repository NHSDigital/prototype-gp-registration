(function () {
  var sprintPath = '/mpr/rft-sprint-6/'
  if (!window.location.pathname.startsWith(sprintPath)) return

  var storageKey = 'rft-sprint-6-previous-page'
  var previous
  try {
    previous = JSON.parse(window.sessionStorage.getItem(storageKey))
  } catch (error) {
    console.error('Unable to read the previous page:', error)
  }

  if (previous && previous.url === document.referrer && previous.url !== window.location.href &&
      previous.url.startsWith(window.location.origin + sprintPath) && previous.heading) {
    document.querySelectorAll('a.nhsuk-back-link').forEach(function (link) {
      link.href = previous.url
      link.textContent = 'Back to ' + previous.heading
      link.addEventListener('click', function (event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        window.history.back()
      })
    })
  }

  window.addEventListener('pagehide', function () {
    var heading = document.querySelector('main h1')
    if (!heading || !heading.textContent.trim()) return
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify({
        url: window.location.href,
        heading: heading.textContent.replace(/\s+/g, ' ').trim()
      }))
    } catch (error) {
      console.error('Unable to save the previous page:', error)
    }
  })
})()
