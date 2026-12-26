async function loadResources() {
    const response = await fetch('./resources.json')
    return await response.json()
}

const counter = document.querySelector('.total-cards')
let resources = []
let selectedCategory = 'all'   
let selectedSort = 'all-cards' 
let searchQuery = ''          

const storageKey = 'resource-catalog:user-items'
const sessionStorageKey = 'resource-catalog:category'
const searchStorageKey = 'resource-catalog:search'
const sortStorageKey = 'resource-catalog:sort'

function saveUsersCards () {
    const usersCards = resources.filter(item => item.isUsers)
    localStorage.setItem(storageKey, JSON.stringify(usersCards))
}

function takeUsersCards() {
    const saved = localStorage.getItem(storageKey)
    if (saved === null) {
        return []
    }

    let parsed
    try {
        parsed = JSON.parse(saved)
    } catch {
        return []
    }

    if (!Array.isArray(parsed)) {
        return []
    }

    return parsed.filter(item => {
        return (
            item !== null &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.title === 'string' &&
            typeof item.category === 'string' &&
            item.isUsers === true &&
            isValidHttpUrl(item.url)
        )
    })
}

const form = document.querySelector('.form')
const errorTexts = form.querySelectorAll('.form__error-text')
const [errorTitle, errorCategory, errorLink] = errorTexts
function showError(element, message) {
    element.textContent = message
    element.style.display = 'block'
}

function isValidHttpUrl(urlLink) {
    try {
        const parsed = new URL(urlLink)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    } catch {
        return false
    }
}

/* ------------------------------------------------------------
   6а. ПРОВЕРКА ДУБЛИКАТОВ: один и тот же ресурс не добавляем дважды
   Ресурс считается тем же, если совпали название и адрес
   (после нормализации: регистр, лишние пробелы, слэш в конце адреса)
   ------------------------------------------------------------ */

function normalizeText(text) {
    return String(text).trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

function normalizeUrl(urlLink) {
    try {
        const parsed = new URL(urlLink)
        const path = parsed.pathname.replace(/\/+$/, '')
        return `${parsed.protocol}//${parsed.host}${path}${parsed.search}`.toLocaleLowerCase()
    } catch {
        return String(urlLink).trim().toLocaleLowerCase()
    }
}

function getResourceKey(title, urlLink) {
    return `${normalizeText(title)}|${normalizeUrl(urlLink)}`
}

const deleteUsersBtn = document.querySelector('.delete__users-cards')
deleteUsersBtn.addEventListener('click', () => {
    localStorage.removeItem(storageKey)
    resources = resources.filter(item => !item.isUsers)
    showResources()
})

form.addEventListener('submit', (event) => {
    event.preventDefault()

    errorTexts.forEach((error) => {
        error.textContent = ''
        error.style.display = 'none'
    })

    const totalTitle = form.querySelector('#title').value.trim()
    const totalCategory = form.querySelector('#category').value.trim()
    const urlLink = form.querySelector('#link').value.trim()

    let isValid = true

    if (totalTitle === '') {
        showError(errorTitle, 'Введите название')
        isValid = false
    }

    if (totalCategory === '') {
        showError(errorCategory, 'Введите категорию')
        isValid = false
    }

    if (!isValidHttpUrl(urlLink)) {
        showError(errorLink, 'Введите корректный адрес, начиная с http:// или https://')
        isValid = false
    }

    if (!isValid) {
        return
    }

    const newKey = getResourceKey(totalTitle, urlLink)
    const isDuplicate = resources.some(item => getResourceKey(item.title, item.url) === newKey)

    if (isDuplicate) {
        showError(errorTitle, 'Такой ресурс уже есть в каталоге')
        return
    }

    const newResource = {
        id: crypto.randomUUID(),
        title: totalTitle,
        category: totalCategory,
        isUsers: true,
        url: urlLink,
        free: true,
        duration: 30
    }

    resources = [...resources, newResource]
    saveUsersCards()
    showResources()
    form.reset()
})

function renderResources(items, container) {
    container.replaceChildren()

    if (items.length === 0) {
        const empty = document.createElement('p')
        empty.textContent = 'Ничего не найдено'
        container.append(empty)
        return
    }

    items.forEach(resource => {
        const card = document.createElement('article')
        card.setAttribute('data-current', '')
        card.dataset.id = resource.id

        const title = document.createElement('h2')
        title.textContent = resource.title

        const info = document.createElement('p')
        info.textContent = `${resource.category}, ${resource.free ? 'бесплатно' : 'платно'}, ${resource.duration} мин`

        const svgNS = 'http://www.w3.org/2000/svg'

        const likeBtn = document.createElement('button')
        likeBtn.setAttribute('data-like', '')
        likeBtn.type = 'button'
        likeBtn.classList.add('btn')
        likeBtn.setAttribute('aria-label', 'Добавить в избранное')
        likeBtn.setAttribute('aria-pressed', resource.isFavorite ? 'true' : 'false')

        if (resource.isFavorite) {
            likeBtn.style.backgroundColor = '#ffc0c0'
        }

        const likeSvg = document.createElementNS(svgNS, 'svg')
        likeSvg.setAttribute('width', '28')
        likeSvg.setAttribute('height', '28')

        const useLike = document.createElementNS(svgNS, 'use')
        useLike.setAttribute('href', './icons/like.svg#like-icon')

        likeSvg.append(useLike)
        likeBtn.append(likeSvg)

        const deleteBtn = document.createElement('button')
        deleteBtn.setAttribute('data-delete', '')
        deleteBtn.type = 'button'
        deleteBtn.classList.add('btn')
        deleteBtn.setAttribute('aria-label', 'Удалить')

        const deleteSvg = document.createElementNS(svgNS, 'svg')
        deleteSvg.setAttribute('width', '28')
        deleteSvg.setAttribute('height', '28')

        const useDelete = document.createElementNS(svgNS, 'use')
        useDelete.setAttribute('href', './icons/delete.svg#delete-icon')

        deleteSvg.append(useDelete)
        deleteBtn.append(deleteSvg)

        const buttonWrapper = document.createElement('div')
        buttonWrapper.classList.add('button__wrapper')
        buttonWrapper.append(likeBtn, deleteBtn)

        card.append(title, info, buttonWrapper)
        container.append(card)
    })
}

const container = document.querySelector('.resources')

/* ============================================================
   10. ЧТО ПОКАЗАТЬ: фильтр -> поиск -> сортировка
   Список для показа строится ЗАНОВО из resources при каждом действии
   ============================================================ */

function sortResources(list) {
    if (selectedSort === 'alphabet') {
        
        return [...list].sort((a, b) => a.title.localeCompare(b.title, 'ru'))
    }

    if (selectedSort === 'liked') {
        return [...list].sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)))
    }

    return list
}

function getVisibleResources() {
    let list = resources

    if (selectedCategory !== 'all') {
        const normalized = selectedCategory.toLocaleLowerCase()
        list = resources.filter(item => item.category.toLocaleLowerCase() === normalized)
    }

    const query = searchQuery.trim().toLocaleLowerCase()
    if (query !== '') {
        list = list.filter(item => item.title.toLocaleLowerCase().includes(query))
    }

    return sortResources(list)
}

function showResources() {
    const visible = getVisibleResources()   
    renderResources(visible, container)
    counter.textContent = `Показано: ${visible.length}`
}

container.addEventListener('click', (event) => {
    console.log('target:', event.target)
    console.log('currentTarget:', event.currentTarget)

    const clickedBtn = event.target.closest('button')
    console.log('closest button:', clickedBtn)

    if (clickedBtn === null) {
        return
    }

    const card = clickedBtn.closest('[data-current]')
    const id = card.dataset.id

    if (clickedBtn.hasAttribute('data-like')) {
        resources = resources.map(item => {
            return item.id === id ? { ...item, isFavorite: !item.isFavorite } : item
        })
        console.log('Избранное переключено: ', id)
    }

    if (clickedBtn.hasAttribute('data-delete')) {
        resources = resources.filter(item => item.id !== id)
        console.log('Запись удалена: ', id)
    }
    saveUsersCards()
    showResources()
})

const categorySelect = document.querySelector('.select-group')

function readSavedCategory() {
    const saved = sessionStorage.getItem(sessionStorageKey)
    if (saved === null) {
        return 'all'
    }
    const exists = Array.from(categorySelect.options).some(option => option.value === saved)
    return exists ? saved : 'all'
}

categorySelect.addEventListener('change', (event) => {
    selectedCategory = event.target.value

    if (selectedCategory === 'all') {
        sessionStorage.removeItem(sessionStorageKey)
    } else {
        sessionStorage.setItem(sessionStorageKey, selectedCategory)
    }

    showResources()
})

const sortSelect = document.querySelector('.sort-group')

sortSelect.addEventListener('change', (event) => {
    selectedSort = event.target.value 
    sessionStorage.setItem(sortStorageKey, selectedSort)
    showResources()
})

const searchField = document.querySelector('.seacrh-field')
const searchBtn = document.querySelector('.seacrh-btn')

function handleSearch() {
    searchQuery = searchField.value 
    if (searchQuery.trim() === '') {
        sessionStorage.removeItem(searchStorageKey)
    } else {
        sessionStorage.setItem(searchStorageKey, searchQuery)
    }
    showResources()
}

searchBtn.addEventListener('click', handleSearch)

loadResources().then(data => {
    const knownKeys = new Set(data.map(item => getResourceKey(item.title, item.url)))
    const uniqueUserCards = takeUsersCards().filter(item => {
        const key = getResourceKey(item.title, item.url)
        if (knownKeys.has(key)) {
            return false
        }
        knownKeys.add(key)
        return true
    })

    resources = [...data, ...uniqueUserCards]

    selectedCategory = readSavedCategory()
    categorySelect.value = selectedCategory

    searchQuery = sessionStorage.getItem(searchStorageKey) ?? ''
    searchField.value = searchQuery

    const savedSort = sessionStorage.getItem(sortStorageKey)
    const sortExists = Array.from(sortSelect.options).some(option => option.value === savedSort)
    selectedSort = sortExists ? savedSort : 'all-cards'
    sortSelect.value = selectedSort

    showResources()
})