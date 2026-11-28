import { defineRailway, github, preserve, project, service } from 'railway/iac';

export default defineRailway(ctx => {
  // Some CLI versions evaluate once without context before loading the linked project.
  // When context is present, refuse to manage an unrelated project.
  if (
    ctx.projectId &&
    ctx.projectId !== 'a2f56a74-1b60-4657-aa06-6b49373fee84'
  ) {
    throw new Error(
      'Vincule o projeto screensharing antes de aplicar esta configuração.',
    );
  }

  // The name must match the live service: a different one makes `railway config apply` delete
  // ReShare and create an empty service. Deploys come from the GitHub repo; the custom domain
  // (reshare.arthur-resende.com.br, behind Cloudflare) is managed separately with `railway domain`.
  // Keep the platform default ON_FAILURE unset. CLI 5.44 serializes it as null, so spelling it out
  // causes a perpetual false diff.
  const reshare = service('ReShare', {
    source: github('ArthurResendeC/WebRTC-Screen-Sharing'),
    build: { builder: 'RAILPACK', buildCommand: 'bun run build' },
    // O mesmo comando do script `start`, sem o `bun run` em volta: ele ficaria residente
    // ao lado do servidor só para esperá-lo (README.md, "Memória do servidor").
    start: 'bun --cwd dist index.js',
    healthcheck: '/health',
    healthcheckTimeout: 60,
    replicas: 1,
    deploy: {
      restartPolicyMaxRetries: 3,
      // Serverless: sleeps when idle and wakes on the next request.
      sleepApplication: false,
    },
    env: {
      PORT: '3000',
      NODE_ENV: 'production',
      MAX_VIDEO_BITRATE: '15000000',
      // Camada de mídia. Comece em 'webrtc'; troque para 'cloudflare' quando o
      // app Cloudflare Realtime estiver validado. Rollback = voltar e reiniciar.
      MEDIA_PROVIDER: 'webrtc',
      // Só o interpretador do JavaScriptCore, sem JIT: o servidor segura ~40 % menos memória
      // e cada mensagem de signaling leva microssegundos a mais (README.md, "Memória do
      // servidor"). Rollback = remover a variável e reiniciar.
      BUN_JSC_useJIT: '0',
      // Segredos definidos fora da IaC (`railway variables set ... --service ReShare`);
      // `preserve()` impede que o apply os apague. CLOUDFLARE_REALTIME_APP_ID e
      // CLOUDFLARE_REALTIME_APP_SECRET seguem o mesmo caminho quando MEDIA_PROVIDER=cloudflare.
      ROOM_TOKEN_SECRET: preserve(),
      ORIGIN_AUTH_SECRET: preserve(),
    },
  });

  return project('screensharing', { resources: [reshare] });
});
