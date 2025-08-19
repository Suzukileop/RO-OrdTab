import React from 'react'
export type Task = {
  id: string
  duration: number
  predecessors: string[]
}

export type NodeInfo = {
  id: string
  duration: number
  pred: string[]
  succ: string[]
}

export type Early = Record<string, { start: number; finish: number; duration: number }>
export type Late = Record<string, { start: number; finish: number; totalFloat: number; freeFloat: number }>

export const DemoDataset: Task[] = [
  { id: 'Deb', duration: 0, predecessors: [] },
  { id: 'a', duration: 3, predecessors: ['Deb'] },
  { id: 'b', duration: 4, predecessors: ['a'] },
  { id: 'c', duration: 1, predecessors: ['b'] },
  { id: 'd', duration: 4, predecessors: ['Deb'] },
  { id: 'e', duration: 2, predecessors: ['d', 'h'] },
  { id: 'f', duration: 5, predecessors: ['e', 'i'] },
  { id: 'g', duration: 1, predecessors: ['Deb'] },
  { id: 'h', duration: 3, predecessors: ['g'] },
  { id: 'i', duration: 5, predecessors: ['h'] },
  { id: 'j', duration: 2, predecessors: ['i'] },
  { id: 'k', duration: 3, predecessors: ['Deb'] },
  { id: 'l', duration: 4, predecessors: ['i'] },
  { id: 't', duration: 10, predecessors: ['i'] }, // Déplacé avant 'm' pour éviter la dépendance circulaire
  { id: 'm', duration: 2, predecessors: ['t'] },
  { id: 'n', duration: 2, predecessors: ['c', 'f', 'm'] },
  { id: 'o', duration: 3, predecessors: ['n'] },
  { id: 'p', duration: 3, predecessors: ['o'] },
  { id: 'q', duration: 2, predecessors: ['k', 'n', 'o'] },
  { id: 'r', duration: 1, predecessors: ['q'] },
  { id: 's', duration: 3, predecessors: ['r'] }
]

// Fonction pour détecter les cycles avant de construire le graphe
function detectCycle(tasks: Task[]): { hasCycle: boolean; cyclePath?: string[] } {
  const nodes: Record<string, NodeInfo> = {}
  tasks.forEach(t => {
    nodes[t.id] = { id: t.id, duration: t.duration, pred: [...t.predecessors], succ: [] }
  })
  Object.values(nodes).forEach(n => {
    n.pred.forEach(p => {
      if (!nodes[p]) return // Ignorer les prédécesseurs inexistants
      nodes[p].succ.push(n.id)
    })
  })

  // DFS pour détecter les cycles
  const visited = new Set<string>()
  const recStack = new Set<string>()
  const cyclePath: string[] = []

  function dfs(nodeId: string): boolean {
    if (recStack.has(nodeId)) {
      cyclePath.push(nodeId)
      return true
    }
    if (visited.has(nodeId)) return false

    visited.add(nodeId)
    recStack.add(nodeId)

    for (const succId of nodes[nodeId]?.succ || []) {
      if (dfs(succId)) {
        if (cyclePath.length === 0 || cyclePath[0] !== nodeId) {
          cyclePath.unshift(nodeId)
        }
        return true
      }
    }

    recStack.delete(nodeId)
    return false
  }

  for (const nodeId of Object.keys(nodes)) {
    if (!visited.has(nodeId)) {
      if (dfs(nodeId)) {
        return { hasCycle: true, cyclePath }
      }
    }
  }

  return { hasCycle: false }
}

export function buildGraph(tasks: Task[]): { nodes: Record<string, NodeInfo>; topoOrder: string[]; hasCycle?: boolean; cyclePath?: string[] } {
  const nodes: Record<string, NodeInfo> = {}
  tasks.forEach(t => {
    nodes[t.id] = { id: t.id, duration: t.duration, pred: [...t.predecessors], succ: [] }
  })
  Object.values(nodes).forEach(n => {
    n.pred.forEach(p => {
      if (!nodes[p]) throw new Error(`Prédécesseur ${p} non trouvé pour la tâche ${n.id}`)
      nodes[p].succ.push(n.id)
    })
  })

  // Kahn topological order
  const indeg: Record<string, number> = {}
  Object.values(nodes).forEach(n => indeg[n.id] = n.pred.length)
  const q: string[] = Object.values(nodes).filter(n => indeg[n.id] === 0).map(n => n.id)
  const order: string[] = []
  while (q.length) {
    const v = q.shift()!
    order.push(v)
    nodes[v].succ.forEach(w => {
      indeg[w] -= 1
      if (indeg[w] === 0) q.push(w)
    })
  }
  if (order.length !== Object.keys(nodes).length) {
    const { cyclePath } = detectCycle(tasks)
    console.warn(`⚠️ Cycle détecté dans le graphe: ${cyclePath?.join(' → ') || 'cycle inconnu'}`)
    // Retourner un ordre partiel en excluant les nœuds dans le cycle
    const cycleNodes = new Set(cyclePath || [])
    const validOrder = order.filter(id => !cycleNodes.has(id))
    return { nodes, topoOrder: validOrder, hasCycle: true, cyclePath }
  }
  return { nodes, topoOrder: order, hasCycle: false }
}

export function computeEarly(nodes: Record<string, NodeInfo>, order: string[]): Early {
  const early: Early = {}
  order.forEach(id => {
    const n = nodes[id]
    // Filtrer les prédécesseurs qui sont dans l'ordre topologique (pas dans un cycle)
    const validPreds = n.pred.filter(p => early[p] !== undefined)
    const start = validPreds.length === 0 ? 0 : Math.max(...validPreds.map(p => early[p].finish))
    const finish = start + n.duration
    early[id] = { start, finish, duration: n.duration }
  })
  return early
}

export function computeLate(nodes: Record<string, NodeInfo>, order: string[], early: Early): Late {
  const late: Late = {} as Late
  const projectDuration = Math.max(...order.map(id => early[id].finish))
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i]
    const n = nodes[id]
    // Filtrer les successeurs qui sont dans l'ordre topologique (pas dans un cycle)
    const validSuccs = n.succ.filter(s => late[s] !== undefined)
    const latestFinish = validSuccs.length === 0 ? projectDuration : Math.min(...validSuccs.map(s => late[s].start))
    const latestStart = latestFinish - n.duration
    const totalFloat = latestStart - early[id].start
    const freeFloat = validSuccs.length === 0 ? 0 : Math.min(...validSuccs.map(s => early[s].start)) - early[id].finish
    late[id] = { start: latestStart, finish: latestFinish, totalFloat, freeFloat }
  }
  return late
}

export function computeSchedule(tasks: Task[]) {
  const { nodes, topoOrder, hasCycle, cyclePath } = buildGraph(tasks)
  
  // Identifier les tâches terminales (sans successeurs)
  const terminalTasks = topoOrder.filter(id => nodes[id].succ.length === 0)
  
  // Ajouter la tâche finale 'F' avec les tâches terminales comme antécédents
  const tasksWithFinal = [...tasks]
  if (terminalTasks.length > 0) {
    tasksWithFinal.push({
      id: 'F',
      duration: 0,
      predecessors: terminalTasks
    })
  }
  
  // Recalculer avec la tâche finale
  const { nodes: nodesWithFinal, topoOrder: topoOrderWithFinal, hasCycle: hasCycleWithFinal, cyclePath: cyclePathWithFinal } = buildGraph(tasksWithFinal)
  
  try {
    const early = computeEarly(nodesWithFinal, topoOrderWithFinal)
    const late = computeLate(nodesWithFinal, topoOrderWithFinal, early)
    const criticalPath = topoOrderWithFinal.filter(id => late[id] && late[id].totalFloat === 0)
    
    // Debug: Afficher les calculs
    console.log('=== DEBUG CALCULS ===')
    console.log('Ordre topologique:', topoOrderWithFinal)
    console.log('Dates au plus tôt:', early)
    console.log('Dates au plus tard:', late)
    console.log('Chemin critique:', criticalPath)
    console.log('=====================')
    
    return { 
      nodes: nodesWithFinal, 
      topoOrder: topoOrderWithFinal, 
      early, 
      late, 
      criticalPath,
      hasCycle: hasCycleWithFinal,
      cyclePath: cyclePathWithFinal
    }
  } catch (error) {
    console.error('Erreur dans le calcul du planning:', error)
    // Retourner un résultat vide en cas d'erreur
    return { 
      nodes: nodesWithFinal, 
      topoOrder: topoOrderWithFinal, 
      early: {}, 
      late: {}, 
      criticalPath: [],
      hasCycle: hasCycleWithFinal,
      cyclePath: cyclePathWithFinal
    }
  }
}

export const TasksInput: React.FC<{ 
  tasks: Task[]; 
  onChange: (t: Task[]) => void;
  isValidated: boolean;
  setIsValidated: (validated: boolean) => void;
}> = ({ tasks, onChange, isValidated, setIsValidated }) => {
  const [local, setLocal] = React.useState<Task[]>(tasks)
  const [newTask, setNewTask] = React.useState<{ id: string; duration: number; predecessors: string }>({
    id: '', duration: 0, predecessors: ''
  })
  const [editingTask, setEditingTask] = React.useState<{ id: string; duration: number; predecessors: string } | null>(null)
  const [hoveredCol, setHoveredCol] = React.useState<number | null>(null)
  const [error, setError] = React.useState<string>('')
  const [success, setSuccess] = React.useState<string>('')

  React.useEffect(() => {
    setLocal(tasks)
    // L'état de validation doit être conservé entre les sections
  }, [tasks])

  function addTask() {
    if (!newTask.id.trim()) {
      setError('L\'ID de la tâche est requis')
      return
    }
    
    // Vérifier que l'ID n'existe pas déjà dans les tâches existantes
    if (local.some(t => t.id === newTask.id.trim())) {
      setError('Une tâche avec cet ID existe déjà')
      return
    }
    
    let nextTasks = [...local]
    
    // Si c'est la première tâche et qu'il n'y a pas de tâche "Deb", l'ajouter automatiquement
    if (nextTasks.length === 0 && !nextTasks.some(t => t.id === 'Deb')) {
      const startTask: Task = { id: 'Deb', duration: 0, predecessors: [] }
      nextTasks.push(startTask)
      setSuccess('✅ Tâche de début fictive "Deb" ajoutée automatiquement')
    }
    
    // Créer la nouvelle tâche avec l'ID saisi par l'utilisateur
    const taskToAdd: Task = {
      id: newTask.id.trim(),
      duration: Number(newTask.duration) || 0,
      predecessors: newTask.predecessors.trim() ? 
        newTask.predecessors.split(',').map(p => p.trim()).filter(Boolean) : 
        ['Deb']
    }
    
    // Ajouter la nouvelle tâche
    nextTasks.push(taskToAdd)
    setLocal(nextTasks)
    
    // Réinitialiser l'état de validation car de nouvelles tâches ont été ajoutées
    setIsValidated(false)
    
    // Réinitialiser le formulaire
    setNewTask({ id: '', duration: 0, predecessors: '' })
    setError('')
    
    setSuccess(`✅ Tâche "${taskToAdd.id}" ajoutée au tableau`)
    
    // Effacer le message de succès après 3 secondes
    setTimeout(() => setSuccess(''), 3000)
  }

  function editTask(index: number) {
    const task = local[index]
    
    setEditingTask({
      id: task.id,
      duration: task.duration,
      predecessors: task.predecessors.join(', ')
    })
  }

  function saveEdit() {
    if (!editingTask) return
    
    if (!editingTask.id.trim()) {
      setError('L\'ID de la tâche est requis')
      return
    }
    
    const predecessors = editingTask.predecessors.split(',').map(p => p.trim()).filter(Boolean)
    
    // Vérifier que tous les antécédents existent
    const existingIds = local.map(t => t.id)
    const invalidPredecessors = predecessors.filter(p => !existingIds.includes(p))
    
    if (invalidPredecessors.length > 0) {
      setError(`Antécédents invalides : ${invalidPredecessors.join(', ')}. Ces tâches n'existent pas.`)
      return
    }
    
    const updatedTask: Task = {
      id: editingTask.id.trim(),
      duration: Number(editingTask.duration) || 0,
      predecessors
    }
    
    const next = local.map(t => t.id === editingTask.id ? updatedTask : t)
    
    // Détecter et afficher les cycles sans les empêcher
    try {
      const { hasCycle, cyclePath } = detectCycle(next)
      if (hasCycle) {
        setError(`⚠️ Cycle détecté : ${cyclePath?.join(' → ')}. Le calcul peut être incorrect.`)
      }
    } catch (error) {
      setError(`⚠️ Erreur de validation : ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    }
    
    setLocal(next)
    onChange(next)
    setEditingTask(null)
    setError('')
    
    // Réinitialiser l'état de validation car des tâches ont été modifiées
    setIsValidated(false)
  }

  function cancelEdit() {
    setEditingTask(null)
    setError('')
  }

  function deleteTask(index: number) {
    const removedId = local[index].id
    
    // Vérifier si d'autres tâches dépendent de cette tâche
    const dependentTasks = local.filter(t => t.predecessors.includes(removedId))
    
    if (dependentTasks.length > 0) {
      const warning = `Attention ! La suppression de la tâche "${removedId}" affectera ${dependentTasks.length} autre(s) tâche(s) : ${dependentTasks.map(t => t.id).join(', ')}. Voulez-vous continuer ?`
      if (!window.confirm(warning)) return
    }
    
    const next = local
      .filter((_, i) => i !== index)
      .map(t => ({ ...t, predecessors: t.predecessors.filter(p => p !== removedId) }))
    setLocal(next)
    onChange(next)
    
    // Réinitialiser l'état de validation car des tâches ont été supprimées
    setIsValidated(false)
  }

  function loadTestData() {
    onChange(DemoDataset)
  }

  function resetData() {
    const confirmReset = window.confirm('Voulez-vous vraiment réinitialiser toutes les données ?')
    if (confirmReset) {
      onChange([])
      setError('')
    }
  }

  function recalc() {
    // Clean data and validate
    const cleaned: Task[] = []
    const seen = new Set<string>()
    
    // Add valid tasks
    local.forEach(t => {
      const id = (t.id || '').trim()
      if (!id || seen.has(id)) return
      seen.add(id)
      const duration = Number(t.duration) || 0
      const predecessors = (t.predecessors || []).map(p => p.trim()).filter(Boolean)
      cleaned.push({ id, duration, predecessors })
    })
    
    // Validate predecessors exist
    const ids = new Set(cleaned.map(t => t.id))
    const finalTasks = cleaned.map(t => ({ 
      ...t, 
      predecessors: t.predecessors.filter(p => ids.has(p)) 
    }))
    
    onChange(finalTasks)
  }

  const columnWidth = Math.max(70, Math.floor((window.innerWidth - 200) / Math.max(local.length, 1)))

  return (
    <div className="table-wrap" style={{width: '100%', maxWidth: '100vw'}}>
      <div className="table-title">Entrée de données</div>
      
                    {/* Formulaire d'ajout vertical */}
        <div className="form-section">
          <h3>Ajouter une nouvelle tâche</h3>
          {error && <div className="error-message">{error}</div>}
          {success && <div className="success-message">{success}</div>}
          <div className="form-row">
            <div className="form-group">
              <label>ID de la tâche:</label>
              <input 
                type="text" 
                value={newTask.id} 
                onChange={e => setNewTask({...newTask, id: e.target.value})}
                placeholder="ex: a, b, c..."
                style={{ textTransform: 'lowercase' }}
              />
            </div>
            <div className="form-group">
              <label>Durée:</label>
              <input 
                type="number" 
                min="0"
                value={newTask.duration} 
                onChange={e => setNewTask({...newTask, duration: Number(e.target.value)})}
                placeholder="0"
              />
            </div>
                         <div className="form-group">
               <label>Antécédents (séparés par des virgules):</label>
               <input 
                 type="text" 
                 value={newTask.predecessors} 
                 onChange={e => setNewTask({...newTask, predecessors: e.target.value})}
                placeholder="laissez vide pour tâche de début fictive"
               />
             </div>
            <button className="btn primary" onClick={addTask}>Ajouter au tableau</button>
          </div>
        </div>

        {/* Formulaire de modification */}
        {editingTask && (
          <div className="form-section edit-section">
            <h3>Modifier la tâche</h3>
            {error && <div className="error-message">{error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label>ID de la tâche:</label>
                <input 
                  type="text" 
                  value={editingTask.id} 
                  onChange={e => setEditingTask({...editingTask, id: e.target.value})}
                  style={{ textTransform: 'lowercase' }}
                />
              </div>
              <div className="form-group">
                <label>Durée:</label>
                <input 
                  type="number" 
                  min="0"
                  value={editingTask.duration} 
                  onChange={e => setEditingTask({...editingTask, duration: Number(e.target.value)})}
                />
              </div>
              <div className="form-group">
                <label>Antécédents (séparés par des virgules):</label>
                <input 
                  type="text" 
                  value={editingTask.predecessors} 
                  onChange={e => setEditingTask({...editingTask, predecessors: e.target.value})}
                />
              </div>
              <div className="form-actions">
                <button className="btn primary" onClick={saveEdit}>Sauvegarder</button>
                <button className="btn" onClick={cancelEdit}>Annuler</button>
              </div>
            </div>
          </div>
        )}

      {/* Tableau d'affichage en lecture seule */}
      <div className="table-scroll" style={{width: '100%', marginTop: '20px'}}>
        <table className="tab small" style={{width: '100%'}}>
          <tbody>
                         <tr>
               <th>Tâche</th>
               {local.map((t, index) => (
                 <td key={`id-${index}`} style={{width: columnWidth}}
                     onMouseEnter={() => setHoveredCol(index)}
                     onMouseLeave={() => setHoveredCol(null)}
                     className={hoveredCol === index ? 'col-hovered' : undefined}>
                                       <div className="cell-content">
                      <span className="task-id">{t.id}</span>
                      {hoveredCol === index && (
                         <div className="action-buttons">
                           <button className="edit-btn" onClick={() => editTask(index)} title="Modifier cette tâche">
                             ✏️
                           </button>
                           <button className="delete-btn" onClick={() => deleteTask(index)} title="Supprimer cette tâche">
                             ×
                           </button>
                         </div>
                       )}
                    </div>
                 </td>
               ))}
             </tr>
            <tr>
              <th>Durée</th>
              {local.map((t, index) => (
                <td key={`dur-${index}`} style={{width: columnWidth}}>
                  {t.duration}
                </td>
              ))}
            </tr>
            <tr>
              <th>Antécédents</th>
              {local.map((t, index) => (
                <td key={`pred-${index}`} style={{width: columnWidth}}>
                  {t.predecessors.join(', ')}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        
        {/* Bouton de validation */}
        {local.length > 0 && !isValidated && (
          <div style={{marginTop: 16, textAlign: 'center'}}>
            <button 
              className="btn primary calculate-btn" 
              onClick={() => {
                onChange(local)
                setIsValidated(true)
                setSuccess('✅ Toutes les tâches ont été validées et sauvegardées !')
                setTimeout(() => setSuccess(''), 5000)
              }}
              style={{fontSize: '16px', padding: '12px 24px'}}
            >
              ✅ Valider et sauvegarder ({local.length} tâches)
            </button>
          </div>
        )}
      </div>
      
             <div style={{marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap'}}>
         <button className="btn calculate-btn" onClick={recalc}>Calculer</button>
         <button className="btn test-btn" onClick={loadTestData}>Données de test</button>
         <button className="btn reset-btn" onClick={resetData}>Réinitialiser</button>
       </div>
    </div>
  )
}


