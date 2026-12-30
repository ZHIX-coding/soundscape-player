<script setup>
defineProps({
  records: { type: Array, required: true },
  title: { type: String, default: '专辑与单曲' },
})
</script>
<template>
  <section class="release-shelf">
    <h2>{{ title }}</h2>
    <div class="release-grid">
      <RouterLink v-for="record in records" :key="record.name" :to="record.link">
        <img :src="record.cover" alt="" loading="lazy" decoding="async" />
        <b :title="record.name">{{ record.name }}</b>
        <small>收录 {{ record.tracks.length }} 首</small>
      </RouterLink>
    </div>
  </section>
</template>
<style scoped>
.release-shelf {
  margin: 36px 0;
}
h2 {
  font-size: clamp(20px, 2vw, 25px);
  letter-spacing: -0.035em;
  margin: 0 0 18px;
}
.release-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 164px), 1fr));
  gap: 28px 20px;
}
.release-grid a {
  display: grid;
  min-width: 0;
  text-decoration: none;
  align-content: start;
}
.release-grid img {
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 9px;
  box-shadow: 0 5px 14px #241b1412;
}
.release-grid b {
  display: block;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  margin: 12px 0 4px;
  font-size: 15px;
  letter-spacing: -0.015em;
}
small {
  color: #716e68;
  font-size: 13px;
}
@media (max-width: 600px) {
  .release-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px 14px;
  }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .release-grid img {
    transition:
      transform 0.22s ease,
      box-shadow 0.22s ease;
  }
  .release-grid a:hover img {
    transform: translateY(-4px);
    box-shadow: 0 12px 23px #241b1424;
  }
}
</style>
