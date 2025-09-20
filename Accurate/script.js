document.addEventListener('DOMContentLoaded', () => { 

    // This URL now points to YOUR local backend proxy, which is running from app.py 

    const BACKEND_PROXY_URL = '/api/agent'; 

 

    // --- Element References --- 

    const searchBar = document.getElementById('search-bar'); 

    const voiceBtn = document.getElementById('voice-btn'); 

    const contentArea = document.getElementById('content-area'); 

    const filterButtons = document.querySelectorAll('.quick-filters button'); 

    const userGreeting = document.getElementById('user-greeting'); 

    const mainBody = document.getElementById('main-body'); 

    const dashboardBtn = document.getElementById('dashboard-btn');

    const dashboardPage = document.getElementById('dashboard-page');

    const backToMainBtn = document.getElementById('back-to-main');

    const tableButtons = document.querySelectorAll('.table-btn');

    let fullDataset = []; 

 

    // --- Robust Count-Up Animation --- 

    function animateCounts() { 

        const countElements = document.querySelectorAll('.count-number'); 

        countElements.forEach(el => { 

            const target = parseInt(el.dataset.target); 

            const duration = 2000; // 2 seconds 

            let startTime = null; 

 

            function animationStep(timestamp) { 

                if (!startTime) startTime = timestamp; 

                const progress = Math.min((timestamp - startTime) / duration, 1); 

                const currentVal = Math.floor(progress * target); 

                el.innerHTML = currentVal.toLocaleString(); 

                if (progress < 1) { 

                    window.requestAnimationFrame(animationStep); 

                } 

            } 

            window.requestAnimationFrame(animationStep); 

        }); 

    } 

    animateCounts(); 

 

    // --- 1. Load the Dataset --- 

    Papa.parse('data/mock_data.csv', { 

        download: true, 

        header: true, 

        complete: (results) => { 

            if (results.errors.length > 0) { 

                console.error('Error loading CSV:', results.errors); 

                contentArea.innerHTML = '<p style="color:orange;">Error loading data. Please check if mock_data.csv exists in the data folder.</p>'; 

            } else { 

                fullDataset = results.data.filter(row => row.Candidate_Name); 

                displayTable(fullDataset.slice(0, 50), 'All Orders (First 50)'); 

            } 

        } 

    }); 

 

    // --- Voice Assistant Logic --- 

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition; 

    const SpeechSynthesis = window.speechSynthesis; 

    const SpeechGrammarList = window.SpeechGrammarList || window.webkitSpeechGrammarList; 

    const SpeechGrammar = window.SpeechGrammar || window.webkitSpeechGrammar; 

    let recognitionTimeout; 

     

    // Flag to manage the state of the voice recognition 

    let isListeningForQuery = false; 

    let recognitionActive = null; 

 

    if (SpeechRecognition && SpeechGrammarList) { 

        // Define grammar for wake word 

        const grammarStr = '#JSGF V1.0; grammar wake; public <wake> = hey accurate | accurate;'; 

        const speechRecognitionList = new SpeechGrammarList(); 

        speechRecognitionList.addFromString(grammarStr, 1); 

 

        // Function to handle speaking with a promise 

        const speak = (text) => { 

            return new Promise(resolve => { 

                const utterance = new SpeechSynthesisUtterance(text); 

                utterance.onstart = () => { 

                    mainBody.classList.add('is-active-listening'); 

                    voiceBtn.classList.add('is-speaking'); 

                }; 

                utterance.onend = () => { 

                    mainBody.classList.remove('is-active-listening'); 

                    voiceBtn.classList.remove('is-speaking'); 

                    resolve(); // Resolve the promise when speech ends 

                }; 

                SpeechSynthesis.speak(utterance); 

            }); 

        }; 

 

        // Recognition for the wake word "hey accurate" 

        const wakeWordRecognition = new SpeechRecognition(); 

        wakeWordRecognition.grammars = speechRecognitionList; 

        wakeWordRecognition.lang = 'en-US'; 

        wakeWordRecognition.continuous = true; 

        wakeWordRecognition.interimResults = false; 

 

        wakeWordRecognition.onstart = () => { 

            console.log('Listening for wake word "hey accurate"...'); 

            recognitionActive = wakeWordRecognition; 

            // Do not add is-speaking here to avoid constant glow 

        }; 

 

        wakeWordRecognition.onresult = (event) => { 

            const transcript = event.results[event.results.length - 1][0].transcript.trim().toLowerCase(); 

            console.log('Transcript:', transcript); 

            if (transcript.includes('hey accurate') || transcript.includes('accurate') && !isListeningForQuery) { 

                isListeningForQuery = true; 

                wakeWordRecognition.stop(); 

                 

                speak('Hey user, how can I help you?').then(() => { 

                    userGreeting.textContent = 'How can I help you?'; 

                    searchBar.placeholder = 'Listening...'; 

                     

                    setTimeout(() => { 

                        queryRecognition.start(); 

                    }, 500);  

                }); 

            } 

        }; 

 

        wakeWordRecognition.onend = () => { 

             // We only restart the wake word recognition if the query isn't active 

            if (!isListeningForQuery) { 

                wakeWordRecognition.start(); 

            } 

        }; 

 

        wakeWordRecognition.onerror = (event) => { 

            console.error('Wake word recognition error:', event.error); 

            if (!isListeningForQuery) { 

                wakeWordRecognition.start(); 

            } 

        }; 

         

        // Recognition for the user's query 

        const queryRecognition = new SpeechRecognition(); 

        queryRecognition.lang = 'en-US'; 

        queryRecognition.continuous = false; 

        queryRecognition.interimResults = false; 

 

        queryRecognition.onstart = () => { 

            console.log('Listening for query...'); 

            clearTimeout(recognitionTimeout); 

            mainBody.classList.add('is-active-listening'); 

            searchBar.placeholder = 'Listening...'; 

            userGreeting.textContent = 'How can I help you?'; 

            voiceBtn.classList.add('is-speaking'); 

             

            // Set a timeout to stop listening after 5 seconds of silence 

            recognitionTimeout = setTimeout(() => { 

                queryRecognition.stop(); 

            }, 10000); 

        }; 

 

        queryRecognition.onresult = (event) => { 

            clearTimeout(recognitionTimeout); 

            const transcript = event.results[0][0].transcript; 

            console.log('User said:', transcript); 

            searchBar.value = transcript; 

            handleSearchQuery(transcript); 

        }; 

 

        queryRecognition.onend = () => { 

            clearTimeout(recognitionTimeout); 

            isListeningForQuery = false; 

            searchBar.placeholder = 'Ask anything about your data...'; 

            userGreeting.textContent = 'Hey User, How can I help you?'; 

            mainBody.classList.remove('is-active-listening'); 

            voiceBtn.classList.remove('is-speaking'); 

            wakeWordRecognition.start(); 

        }; 

 

        queryRecognition.onerror = (event) => { 

            console.error('Query recognition error:', event.error); 

            isListeningForQuery = false; 

            searchBar.placeholder = 'Ask anything about your data...'; 

            userGreeting.textContent = 'Hey User, How can I help you?'; 

            mainBody.classList.remove('is-active-listening'); 

            voiceBtn.classList.remove('is-speaking'); 

            wakeWordRecognition.start(); 

        }; 

 

        // Start listening for the wake word when the page loads 

        wakeWordRecognition.start(); 

         

        // Manual button click to start a query 

        voiceBtn.addEventListener('click', () => { 

            wakeWordRecognition.stop(); 

            isListeningForQuery = true; 

            speak('How can I help you?').then(() => { 

                userGreeting.textContent = 'How can I help you?'; 

                searchBar.placeholder = 'Listening...'; 

                setTimeout(() => { 

                    queryRecognition.start(); 

                }, 500); 

            }); 

        }); 

    } 

 

    // --- 3. The AI Agent Brain (Calls the Backend) --- 

    searchBar.addEventListener('keypress', (e) => { 

        if (e.key === 'Enter') handleSearchQuery(searchBar.value); 

    }); 

 

    async function handleSearchQuery(query) { 

        contentArea.innerHTML = `<h2><i class="fas fa-spinner fa-spin"></i> Thinking...</h2>`; 

 

        // Define the "tools" or functions our AI agent can use 

        const tools = [{ 

            functionDeclarations: [ 

                { 

                    name: 'showTable', 

                    description: "Displays a table of orders. Can be filtered by status like 'PENDING', 'COMPLETED', or 'IN ADJUDICATION'.", 

                    parameters: { type: 'OBJECT', properties: { statusFilter: { type: 'STRING' } } } 

                }, 

                { 

                    name: 'createGraph', 

                    description: "Creates a bar chart of data, grouped by a field like 'Package' or 'Order_Status'.", 

                    parameters: { type: 'OBJECT', properties: { groupByField: { type: 'STRING' } }, required: ['groupByField'] } 

                }, 

                { 

                    name: 'showPassFailRate', 

                    description: 'Displays a donut chart showing the pass/fail rate based on the Final_Result column.', 

                    parameters: {} 

                }, 

                { 

                    name: 'calculateAverageTAT', 

                    description: 'Calculates and displays the average Turnaround Time (TAT) for all completed orders.', 

                    parameters: {} 

                } 

            ] 

        }]; 

 

        // Call YOUR BACKEND PROXY instead of the Google API directly 

        try { 

            const response = await fetch(BACKEND_PROXY_URL, { 

                method: 'POST', 

                headers: { 'Content-Type': 'application/json' }, 

                body: JSON.stringify({ 

                    contents: [{ parts: [{ text: query }] }], 

                    tools: tools 

                }) 

            }); 

            if (!response.ok) throw new Error(`Backend error! status: ${response.status}`); 

            const result = await response.json(); 

             

            if (result.error) { 

                 throw new Error(`Backend returned an error: ${result.error}`); 

            } 

 

            const functionCall = result.candidates[0].content.parts[0].functionCall; 

 

            // Execute the function the AI chose 

            if (functionCall) { 

                const { name, args } = functionCall; 

                switch (name) { 

                    case 'showTable': 

                        showTable(args.statusFilter || 'All'); 

                        break; 

                    case 'createGraph': 

                        createGraph(args.groupByField); 

                        break; 

                    case 'showPassFailRate': 

                        showPassFailRate(); 

                        break; 

                    case 'calculateAverageTAT': 

                        calculateAverageTAT(); 

                        break; 

                    default: 

                        contentArea.innerHTML = `<p>AI suggested an unknown function: ${name}</p>`; 

                } 

            } else { 

                contentArea.innerHTML = `<p>Sorry, I couldn't determine a specific action for that query. Please try again.</p>`; 

            } 

        } catch (error) { 

            console.error('Error with AI Agent:', error); 

            contentArea.innerHTML = `<p style="color:orange;">There was an error communicating with the backend. Is the Python server running? Check the console for details.</p>`; 

        } 

    } 

 

    // --- 4. "Tools" - The JavaScript functions the AI can call --- 

    function showTable(statusFilter = 'All') { 

        filterButtons.forEach(btn => btn.classList.remove('active')); 

        const targetButton = document.querySelector(`.quick-filters button[data-status="${statusFilter}"]`); 

        if(targetButton) targetButton.classList.add('active'); 

         

        const data = (statusFilter === 'All') ? fullDataset : fullDataset.filter(row => row.Order_Status === statusFilter); 

         

        // Check for no data and speak the message 

        if (data.length === 0) { 

            speak("Sorry, couldn't find the relevant data."); 

        } 

         

        displayTable(data.slice(0, 50), `${statusFilter} Orders`); 

    } 

 

    function createGraph(groupByField) { 

        createBarChart(fullDataset, groupByField, `Orders by ${groupByField}`); 

    } 

 

    function showPassFailRate() { 

        createDonutChart(countBy(fullDataset, 'Final_Result'), 'Completion Status Summary'); 

    } 

 

    function calculateAverageTAT() { 

        const avgTime = calculateAverage(fullDataset, 'TurnaroundTime'); 

        displayStats({ 'Average Turnaround Time': `${avgTime.toFixed(2)} Days` }, 'TAT Analysis'); 

    } 

 

    // --- 5. Content Generation & Other Functions --- 

    function displayTable(data, title) { 

        contentArea.innerHTML = ''; 

        if (!data || data.length === 0) { 

            contentArea.innerHTML = `<h2>${title}</h2><p>No data available.</p>`; 

            return; 

        } 

        const headers = Object.keys(data[0]); 

        let tableHTML = `<h2>${title}</h2><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>`; 

        data.forEach(row => { 

            tableHTML += `<tr>${headers.map(h => `<td>${row[h] || ''}</td>`).join('')}</tr>`; 

        }); 

        tableHTML += `</tbody></table>`; 

        contentArea.innerHTML = tableHTML; 

    } 

 

    function createDonutChart(data, title) { 

        const canvas = document.createElement('canvas'); 

        contentArea.innerHTML = `<h2>${title}</h2>`; 

        contentArea.appendChild(canvas); 

        new Chart(canvas, { 

            type: 'doughnut', 

            data: { 

                labels: Object.keys(data), 

                datasets: [{ 

                    label: 'Count', 

                    data: Object.values(data), 

                    backgroundColor: ['#00A9FF', '#E4007C', '#20c997'], 

                    borderColor: '#0A1931', 

                    borderWidth: 4 

                }] 

            }, 

            options: { 

                responsive: true, 

                plugins: { legend: { labels: { color: '#E2E8F0' } } } 

            } 

        }); 

    } 

     

    function createBarChart(data, categoryField, title) { 

        const counts = countBy(data, categoryField); 

        const canvas = document.createElement('canvas'); 

        contentArea.innerHTML = `<h2>${title}</h2>`; 

        contentArea.appendChild(canvas); 

        new Chart(canvas, { 

            type: 'bar', 

            data: { 

                labels: Object.keys(counts), 

                datasets: [{ 

                    label: title, 

                    data: Object.values(counts), 

                    backgroundColor: 'rgba(0, 169, 255, 0.6)', 

                    borderColor: 'rgba(0, 169, 255, 1)', 

                    borderWidth: 1, 

                    borderRadius: 5 

                }] 

            }, 

            options: { 

                scales: { 

                    y: { ticks: { color: '#E2E8F0' }, grid: { color: 'rgba(226, 232, 240, 0.2)' } }, 

                    x: { ticks: { color: '#E2E8F0' }, grid: { color: 'transparent' } } 

                }, 

                plugins: { legend: { labels: { color: '#E2E8F0' } } } 

            } 

        }); 

    } 

 

    function displayStats(stats, title) { 

        contentArea.innerHTML = ''; 

        let statsHTML = `<h2>${title}</h2><div class="stats-grid">`; 

        for (const [key, value] of Object.entries(stats)) { 

            statsHTML += `<div class="stat-card"><h3>${key}</h3><p>${value}</p></div>`; 

        } 

        statsHTML += `</div>`; 

        contentArea.innerHTML = statsHTML; 

    } 

     

    filterButtons.forEach(button => { 

        button.addEventListener('click', () => { 

            showTable(button.dataset.status); 

        }); 

    }); 

 

    function countBy(data, key) { 

        const counts = {}; 

        for(const row of data){ 

            const value = row[key] || 'N/A'; 

            counts[value] = (counts[value] || 0) + 1; 

        } 

        return counts; 

    } 

 

    function calculateAverage(data, key) { 

        let total = 0; 

        let count = 0; 

        data.forEach(row => { 

            const value = parseFloat(row[key]); 

            if (!isNaN(value)) { 

                total += value; 

                count++; 

            } 

        }); 

        return count > 0 ? total / count : 0; 

    } 

    // --- Dashboard Navigation ---
    
    // Show dashboard page
    dashboardBtn.addEventListener('click', () => {
        dashboardPage.classList.remove('hidden');
        mainBody.style.overflow = 'hidden';
    });

    // Hide dashboard page and return to main
    backToMainBtn.addEventListener('click', () => {
        dashboardPage.classList.add('hidden');
        mainBody.style.overflow = 'auto';
    });

    // Handle table button clicks
    tableButtons.forEach(button => {
        button.addEventListener('click', () => {
            const tableName = button.dataset.table;
            console.log(`Clicked on table: ${tableName}`);
            
            // You can add specific functionality for each table here
            // For now, we'll just show an alert and return to main page
            alert(`You clicked on: ${tableName}\n\nThis would typically show data for the ${tableName} table.`);
            
            // Return to main page after clicking
            dashboardPage.classList.add('hidden');
            mainBody.style.overflow = 'auto';
        });
    });

    // Close dashboard when clicking outside (optional)
    dashboardPage.addEventListener('click', (e) => {
        if (e.target === dashboardPage) {
            dashboardPage.classList.add('hidden');
            mainBody.style.overflow = 'auto';
        }
    });

}); 