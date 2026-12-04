(() => {
  const contents = document.querySelector('.contents details');
  const compact = window.matchMedia('(max-width: 800px)');
  const fitContents = () => { contents.open = !compact.matches; };
  fitContents();
  compact.addEventListener('change', fitContents);
  contents.addEventListener('click', event => {
    if (compact.matches && event.target.closest('a')) contents.open = false;
  });
})();
