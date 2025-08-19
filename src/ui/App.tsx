import React, { useMemo, useState } from 'react'
import { computeSchedule, DemoDataset, Task, TasksInput } from '../utils/schedule'

type PageKey = 'input' | 'early' | 'critical' | 'late' | 'float'

export const App: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([])
  const [active, setActive] = useState<PageKey>('input')
  const [isValidated, setIsValidated] = useState<boolean>(false)

  const result = useMemo(() => computeSchedule(tasks), [tasks])
  
  // Afficher un avertissement si un cycle est détecté
  const cycleWarning = result.hasCycle && result.cyclePath ? (
    <div style={{
      background: '#fff3cd',
      border: '1px solid #ffeaa7',
      color: '#856404',
      padding: '10px',
      margin: '10px 0',
      borderRadius: '4px',
      fontSize: '14px'
    }}>
      ⚠️ <strong>Cycle détecté :</strong> {result.cyclePath.join(' → ')}. 
      Les calculs peuvent être incorrects pour les tâches impliquées dans le cycle.
    </div>
  ) : null

  return (
    <div className="page">
      <div className="header">
        <div className="chip">RECHERCHE OPERATIONNELLE</div>
        <div className="title">
          {active === 'early' && 'Dates au plus tôt'}
          {active === 'critical' && 'Chemin critique'}
          {active === 'late' && 'Dates au plus tard'}
          {active === 'float' && 'Marges'}
          {active === 'input' && 'Méthode de tableau'}
        </div>
        <div className="chip action-chip">Ordonnancement des tâches</div>
      </div>

      <div className="toolbar">
        <button className="btn" onClick={() => setActive('input')}>Entrée de données</button>
        <button className="btn" onClick={() => setActive('early')}>Dates au plus tôt</button>
        <button className="btn" onClick={() => setActive('critical')}>Chemin critique</button>
        <button className="btn" onClick={() => setActive('late')}>Dates au plus tard</button>
        <button className="btn" onClick={() => setActive('float')}>Marges</button>
      </div>

      {cycleWarning}

      {active === 'input' && (
        <TasksInput 
          tasks={tasks} 
          onChange={setTasks}
          isValidated={isValidated}
          setIsValidated={setIsValidated}
        />
      )}

      {active === 'early' && (
        <EarlyTable tasks={tasks} />
      )}

      {active === 'critical' && (
        <CriticalPathView tasks={tasks} />
      )}

      {active === 'late' && (
        <LateTable tasks={tasks} />
      )}

      {active === 'float' && (
        <FloatTable tasks={tasks} />
      )}

      {/* footer note intentionally removed */}
    </div>
  )
}

const EarlyTable: React.FC<{ tasks: Task[] }> = ({ tasks }) => {
  const { early, late, topoOrder, nodes } = useMemo(() => computeSchedule(tasks), [tasks])
  
  // Créer des sections dynamiques basées sur les tâches réelles
  // Exclure seulement la tâche "Deb" de l'affichage, garder "F"
  // Trier par ordre alphabétique pour un affichage organisé
  const displayTasks = topoOrder
    .filter(id => id !== 'Deb')
    .sort((a, b) => {
      // Mettre "F" à la fin, sinon trier alphabétiquement
      if (a === 'F') return 1
      if (b === 'F') return -1
      return a.localeCompare(b)
    })
  
  // Diviser les tâches en sections pour un affichage organisé
  const createSections = (tasks: string[]) => {
    if (tasks.length === 0) return []
    
    const sections = []
    const tasksPerSection = 8 // Maximum 8 tâches par section
    
    for (let i = 0; i < tasks.length; i += tasksPerSection) {
      sections.push(tasks.slice(i, i + tasksPerSection))
    }
    
    return sections
  }
  
  const sections = createSections(displayTasks)
  
  // Fonction pour obtenir tous les antécédents d'une tâche
  const getAllPredecessorsInfo = (taskId: string) => {
    // Pour la tâche 'F', utiliser les informations du graphe calculé
    if (taskId === 'F') {
      const nodeInfo = nodes[taskId]
      if (!nodeInfo || nodeInfo.pred.length === 0) return null
      
      const predecessors = nodeInfo.pred.map(predId => {
        const predTask = tasks.find(t => t.id === predId)
        return {
          id: predId,
          start: early[predId]?.start || 0,
          duration: predTask?.duration || 0
        }
      })
      
      return predecessors
    }
    
    // Pour les autres tâches, utiliser les tâches originales
    const task = tasks.find(t => t.id === taskId)
    if (!task || task.predecessors.length === 0) return null
    
    const predecessors = task.predecessors.map(predId => {
      const predTask = tasks.find(t => t.id === predId)
      return {
        id: predId,
        start: early[predId]?.start || 0,
        duration: predTask?.duration || 0
      }
    }).filter(pred => early[pred.id] !== undefined) // Filtrer les prédécesseurs dans un cycle
    
    return predecessors
  }
  
  // Fonction pour créer une cellule 2x2 pour chaque tâche
  const createTaskCell = (taskId: string) => {
    const predsInfo = getAllPredecessorsInfo(taskId)
    const taskStart = early[taskId]?.start || 0
    const taskDuration = early[taskId]?.duration || 0
    
    // Vérifier si la tâche fait partie du chemin critique
    const isCritical = late[taskId]?.totalFloat === 0
    
    return (
      <div key={taskId} className={`task-cell ${isCritical ? 'critical-task-cell' : ''}`}>
        <table className="inner-table">
          <tbody>
            <tr>
              <td className="danger">{taskStart}</td>
              <td>{taskId}</td>
            </tr>
            <tr>
              <td className="danger">
                {predsInfo ? (
                  predsInfo.map((pred, index) => (
                    <div key={index}>{pred.start || 0}</div>
                  ))
                ) : (
                  taskStart
                )}
              </td>
              <td>
                {predsInfo ? (
                  predsInfo.map((pred, index) => (
                    <div key={index}>{pred.id} {pred.duration || 0}</div>
                  ))
                ) : (
                  `${taskId} ${taskDuration}`
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  }
  
  return (
    <div className="table-wrap">
      <div className="table-title">Dates au plus tôt</div>
      
      {sections.map((section, index) => (
        <div key={index} className="table-section">
        <div className="task-row">
            {section.map(id => createTaskCell(id))}
      </div>
        </div>
      ))}
    </div>
  )
}

const CriticalPathView: React.FC<{ tasks: Task[] }> = ({ tasks }) => {
  const { early, late, criticalPath, topoOrder } = useMemo(() => computeSchedule(tasks), [tasks])
  
  // Identifier le chemin critique (tâches avec marge totale = 0)
  // Commencer par "Deb" et inclure toutes les tâches critiques
  const criticalTasks = ['Deb', ...topoOrder.filter(id => id !== 'Deb' && late[id]?.totalFloat === 0)]
  
  return (
    <div className="table-wrap">
      <div className="table-title">Chemin critique</div>
      <div className="critical-path">
        {criticalTasks.map((taskId, index) => (
          <div key={taskId} className="critical-task">
            <div className="task-circle">{taskId}</div>
            {index < criticalTasks.length - 1 && (
              <div className="task-arrow">
                <span className="arrow-duration">
                  {taskId === 'Deb' ? 0 : tasks.find(t => t.id === taskId)?.duration || 0}
                </span>
                <div className="arrow-line"></div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

const LateTable: React.FC<{ tasks: Task[] }> = ({ tasks }) => {
  const { late, nodes, topoOrder } = useMemo(() => computeSchedule(tasks), [tasks])
  
  // Créer des sections dynamiques basées sur les tâches réelles
  // Exclure seulement la tâche "Deb" de l'affichage, garder "F"
  // Trier par ordre alphabétique pour un affichage organisé
  const displayTasks = topoOrder
    .filter(id => id !== 'Deb')
    .sort((a, b) => {
      // Mettre "F" à la fin, sinon trier alphabétiquement
      if (a === 'F') return 1
      if (b === 'F') return -1
      return a.localeCompare(b)
    })
  
  // Diviser les tâches en sections pour un affichage organisé
  const createSections = (tasks: string[]) => {
    if (tasks.length === 0) return []
    
    const sections = []
    const tasksPerSection = 8 // Maximum 8 tâches par section
    
    for (let i = 0; i < tasks.length; i += tasksPerSection) {
      sections.push(tasks.slice(i, i + tasksPerSection))
    }
    
    return sections
  }
  
  const sections = createSections(displayTasks)
  
  // Fonction pour obtenir tous les successeurs d'une tâche (logique inverse des dates au plus tard)
  const getAllSuccessorsInfo = (taskId: string) => {
    const nodeInfo = nodes[taskId]
    if (!nodeInfo || nodeInfo.succ.length === 0) return null
    
    const successors = nodeInfo.succ.map(succId => {
      const succTask = tasks.find(t => t.id === succId)
      return {
        id: succId,
        start: late[succId]?.start || 0,
        duration: succTask?.duration || 0
      }
    })
    
    return successors
  }
  
  // Fonction pour créer une cellule 2x2 pour chaque tâche
  const createTaskCell = (taskId: string) => {
    const succsInfo = getAllSuccessorsInfo(taskId)
    const taskStart = late[taskId]?.start || 0
    const taskDuration = nodes[taskId]?.duration || 0
    
    // Vérifier si la tâche fait partie du chemin critique
    const isCritical = late[taskId]?.totalFloat === 0
    
    return (
      <div key={taskId} className={`task-cell ${isCritical ? 'critical-task-cell' : ''}`}>
        <table className="inner-table">
          <tbody>
            <tr>
              <td className="danger">{taskStart}</td>
              <td>{taskId}</td>
            </tr>
            <tr>
              <td className="danger">
                {succsInfo ? (
                  succsInfo.map((succ, index) => (
                    <div key={index}>{succ.start}</div>
                  ))
                ) : (
                  taskStart
                )}
              </td>
              <td>
                {succsInfo ? (
                  succsInfo.map((succ, index) => (
                    <div key={index}>
                      {succ.id === 'F' ? `F ${taskDuration}` : `${succ.id} ${succ.duration}`}
                    </div>
                  ))
                ) : (
                  `${taskId} ${taskDuration}`
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  }
  
  return (
    <div className="table-wrap">
      <div className="table-title">Dates au plus tard</div>
      
      {sections.map((section, index) => (
        <div key={index} className="table-section">
        <div className="task-row">
            {section.map(id => createTaskCell(id))}
      </div>
        </div>
      ))}
    </div>
  )
}

 const FloatTable: React.FC<{ tasks: Task[] }> = ({ tasks }) => {
   const { early, late, topoOrder } = useMemo(() => computeSchedule(tasks), [tasks])
   return (
     <div className="table-wrap">
       <div className="table-title">Marges</div>
       <table className="tab small">
         <thead>
           <tr>
             <th>Tâche</th>
             <th>Date plus tôt</th>
             <th>Date plus tard</th>
             <th>Marge</th>
           </tr>
         </thead>
         <tbody>
           {topoOrder.map(id => (
             <tr key={id}>
               <td>{id}</td>
               <td>{early[id]?.start || 0}</td>
               <td>{late[id]?.start || 0}</td>
               <td className={late[id]?.totalFloat === 0 ? 'danger' : undefined}>{late[id]?.totalFloat || 0}</td>
             </tr>
           ))}
         </tbody>
       </table>
     </div>
   )
 }


