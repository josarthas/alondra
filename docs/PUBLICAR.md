# Publicar una versión

Para quien mantiene el proyecto.

1. Cambiar la versión en `package.json` y en `src/entrada.js`; si no coinciden, el armado falla. Cambiarla también en los enlaces de `README.md` y `README.en.md`.
2. `npm run construir` y anotar los cambios en `CHANGELOG.md`.
3. `npm test`, `npm run test:navegador` y `npm run test:paquete`.
4. Etiqueta y versión en GitHub, con la sección de `CHANGELOG.md` como notas:

```text
git tag v<versión>
git push origin v<versión>
gh release create v<versión> alondra.js alondra.mjs alondra.d.ts alondra.d.mts --title "Alondra <versión>" --notes-file notas.md
```

5. npm: ejecutar a mano el flujo `Publicar en npm` desde la etiqueta. Usa publicación de confianza y no guarda ninguna clave.
6. Página: ejecutar a mano el flujo `Página`.

## Si algo sale mal

- Una versión publicada en npm no se puede reemplazar. Se publica otra y la mala se marca con `npm deprecate`.
- La página se restaura ejecutando el flujo desde una etiqueta anterior. Antes hay que permitir las etiquetas `v*` en Settings, Environments, `github-pages`: GitHub solo admite la rama principal al principio.
