# Demonstrações 3D do VIGORA

## Modelo anatômico compartilhado

Todos os exercícios usam o mesmo personagem fornecido no pacote VIGORA_boneco_v2.zip:

- **scripts/character.py**: malha subdividida, rig de 52 ossos, pesos de pele, pose por dual quaternion, escultura e renderizador Studio.
- **scripts/character.npz**: geometria, faces, pesos e juntas serializados. É o asset binário necessário para carregar o personagem sem instalar o pacote de criação MakeHuman/MPFB2.
- **scripts/muscles.py**: mapa anatômico usado para esculpir sulcos e pintar os músculos.
- **scripts/render_squat_realistic.py**: renderizador de referência do agachamento, mantido a partir do pacote recebido.

Esses quatro arquivos são a fonte de verdade da aparência. Para mudar somente a execução, não redesenhe nem edite a malha, o rig, a escultura, o mapa de músculos ou os materiais do personagem.

## Execuções por exercício

- **scripts/render_exercise_catalog.py**: gera os outros 19 movimentos usando Character e Studio diretamente. O personagem não é recriado com primitivas: as articulações são movimentadas no rig original, com comprimentos dos ossos preservados.
- **scripts/render_squat_realistic.py**: mantém a execução do agachamento fornecida junto com o novo personagem.
- **src/features/training/components/ExerciseDemo.tsx**: player compartilhado; escolhe o MP4 pelo exercise.slug.
- **src/features/training/screens/ExerciseDetailScreen.tsx**: integra o vídeo à tela de detalhes. Os músculos-alvo já são destacados no próprio personagem renderizado, por isso não é usado um mapa estático do agachamento para todos os exercícios.

## Exercícios renderizados

Supino reto, supino inclinado, crucifixo, desenvolvimento de ombros, elevação lateral, tríceps na polia, puxada alta, remada baixa, remada curvada, rosca direta, rosca martelo, leg press, cadeira extensora, mesa flexora, stiff, elevação de panturrilhas, abdominal, corrida e bicicleta ergométrica, além do agachamento.

## Padrão dos vídeos

- MP4 H.264, 1080 × 1080, 60 FPS e aproximadamente 6,2 segundos.
- Render do personagem com o mesmo shader/estúdio e a mesma malha anatômica em todas as execuções.
- Músculo principal em vermelho intenso e músculos secundários em vermelho mais suave.
- Repetição contínua e silenciosa pelo expo-video.
- Movimentos de força com descida/retorno controlados; corrida e bicicleta em ciclo contínuo.

## Asset binário do personagem

O arquivo scripts/character.npz é enviado ao repositório em partes Base64 dentro de scripts/character.npz.parts/, para preservar exatamente os bytes do modelo. Antes de executar o renderizador, reconstitua o arquivo original:

```bash
python scripts/restore_character_asset.py
```

O script valida o SHA-256 7458d088d4d2bc47863d09f9ec1a186f7829ded0c3a9962df1c2f298aa788a8b antes de gravar o NPZ. Não há conversão, quantização ou alteração de pesos e vértices. A publicação automatizada adiciona o NPZ restaurado ao repositório e remove as partes temporárias.

## Renderização local

Requisitos: Python 3.12, FFmpeg, dependências EGL/Mesa e bibliotecas Python.

```bash
python -m pip install numpy scipy moderngl pillow
python scripts/restore_character_asset.py
python scripts/render_exercise_catalog.py --check
python scripts/render_exercise_catalog.py supino-reto
python scripts/render_squat_realistic.py
```

O comando --check valida os 19 exercícios, a geometria e os comprimentos dos segmentos ósseos. A renderização requer moderngl e um contexto OpenGL/EGL disponível.

## GitHub Actions

O workflow .github/workflows/render-exercise-catalog.yml reconstitui e verifica o asset original, instala as dependências, valida o rig, renderiza os 19 exercícios em paralelo e renderiza separadamente o agachamento de referência. Todos os MP4s são publicados em um único commit na branch feat/exercise-demo-catalog para evitar disputa entre jobs.
