# VIGORA Mobile — Demonstração de exercício

Pacote de referência para análise da demonstração do agachamento com barra.

- Repositório: https://github.com/devEduLucas/VIGORA_Mobile
- Branch: `feat/exercise-3d-demonstration`
- Pull request: https://github.com/devEduLucas/VIGORA_Mobile/pull/5

## Arquivos

- `src/features/training/components/SquatExerciseDemo.tsx`: componente de reprodução do vídeo com `expo-video`.
- `assets/exercises/squat-barbell.mp4`: mídia que contém a animação do agachamento.
- `assets/exercises/squat-muscle-targets.jpg`: imagem anatômica aprovada para o mapa muscular.
- `src/features/training/components/MuscleTargetMap.tsx`: mapa ilustrativo dos músculos trabalhados.
- `src/features/training/screens/ExerciseDetailScreen.tsx`: tela que integra a demonstração e o mapa muscular.
- `scripts/render_squat.py`: gerador original do vídeo entregue no pacote Claude.
- `package.json`: dependências do aplicativo, incluindo `expo-video`.

## Demonstração em vídeo

O script gera um vídeo H.264 em 1080 × 1080, 60 FPS e 6,2 segundos. A sequência mantém 0,5 s de posição inicial, 3 s de descida, 0,2 s de pausa inferior, 2 s de subida e 0,5 s de transição para o loop. As legendas de fase e textos de instrução foram removidos do quadro; permanecem apenas as indicações discretas das vistas lateral e frontal.

Para gerar localmente, instale Python, FFmpeg, Mesa/EGL e as dependências:

```bash
python -m pip install numpy scikit-image moderngl pillow
python scripts/render_squat.py
```

A branch também inclui um workflow que executa o gerador e valida resolução, taxa de quadros e duração antes de adicionar o MP4 ao repositório.
